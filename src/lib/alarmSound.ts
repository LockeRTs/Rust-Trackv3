/**
 * Синтезированные звуки тревоги через Web Audio API — без внешних mp3-файлов.
 * Короткий двухнотный сигнал в духе мессенджера, затем громкая двухтональная сирена.
 */

type AudioContextCtor = typeof AudioContext;

class AlarmSoundPlayer {
  private ctx: AudioContext | null = null;
  private active = false;
  private sirenTimer: number | null = null;
  private endTimer: number | null = null;
  private chimeTimers = new Set<number>();
  private nodes = new Set<OscillatorNode>();
  private volume = 0.8;
  private onEnded: (() => void) | null = null;

  private getContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctor: AudioContextCtor | undefined =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: AudioContextCtor })
            .webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Вызывается по клику пользователя, чтобы WebView разрешил звук. */
  unlock() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Некоторые WebView не любят пустой буфер — резюмирования контекста достаточно.
    }
  }

  isPlaying(): boolean {
    return this.active;
  }

  /**
   * Запускает сигнал тревоги.
   * @param volumePercent громкость 0–100
   * @param durationMs сколько играть до автоостановки
   * @param onEnded вызывается при автоостановке (не при ручном stop)
   */
  start(volumePercent: number, durationMs: number, onEnded?: () => void) {
    this.stopInternal(false);

    const ctx = this.getContext();
    if (!ctx) {
      onEnded?.();
      return;
    }

    this.volume = Math.min(1, Math.max(0, volumePercent / 100));
    this.onEnded = onEnded ?? null;
    this.active = true;

    const startAt = ctx.currentTime + 0.02;

    // 1. Мягкий сигнал уведомления (как в мессенджере).
    this.playChime(ctx, startAt, this.volume);

    // 2. Сирена начинается после короткой паузы и повторяется, пока не остановят.
    const sirenDelayMs = 520;
    const firstTimer = window.setTimeout(() => {
      this.chimeTimers.delete(firstTimer);
      if (!this.active) return;
      this.playSirenPulse();
      this.sirenTimer = window.setInterval(() => {
        if (this.active) this.playSirenPulse();
      }, 1250);
    }, sirenDelayMs);
    this.chimeTimers.add(firstTimer);

    if (durationMs > 0) {
      this.endTimer = window.setTimeout(() => {
        this.endTimer = null;
        this.stopInternal(true);
      }, durationMs);
    }
  }

  stop() {
    this.stopInternal(false);
  }

  private stopInternal(notify: boolean) {
    if (this.sirenTimer !== null) {
      window.clearInterval(this.sirenTimer);
      this.sirenTimer = null;
    }
    if (this.endTimer !== null) {
      window.clearTimeout(this.endTimer);
      this.endTimer = null;
    }
    for (const timer of this.chimeTimers) window.clearTimeout(timer);
    this.chimeTimers.clear();

    const now = this.ctx?.currentTime ?? 0;
    for (const node of this.nodes) {
      try {
        node.stop(now + 0.02);
      } catch {
        // Узел уже остановлен.
      }
    }
    this.nodes.clear();

    const wasActive = this.active;
    this.active = false;
    const callback = this.onEnded;
    this.onEnded = null;
    if (notify && wasActive) callback?.();
  }

  private track(node: OscillatorNode, cleanup?: () => void) {
    this.nodes.add(node);
    node.onended = () => {
      this.nodes.delete(node);
      cleanup?.();
    };
  }

  private playChime(ctx: AudioContext, startAt: number, volume: number) {
    const notes = [
      { frequency: 783.99, offset: 0, duration: 0.24 },
      { frequency: 1046.5, offset: 0.16, duration: 0.34 },
    ];

    for (const note of notes) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(note.frequency, startAt + note.offset);

        const peak = Math.max(0.0001, 0.22 * volume);
        gain.gain.setValueAtTime(0.0001, startAt + note.offset);
        gain.gain.exponentialRampToValueAtTime(peak, startAt + note.offset + 0.025);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          startAt + note.offset + note.duration
        );

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt + note.offset);
        osc.stop(startAt + note.offset + note.duration + 0.05);
        this.track(osc, () => {
          try {
            gain.disconnect();
          } catch {
            // Узел уже отключён.
          }
        });
      } catch {
        // Пропускаем ноту, если контекст уже закрыт.
      }
    }
  }

  private playSirenPulse() {
    const ctx = this.ctx;
    if (!ctx || this.volume <= 0) return;
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);

    const t = ctx.currentTime + 0.02;
    const cycles = 4;
    const cycle = 0.28;
    const duration = cycles * cycle;
    const peak = Math.max(0.0001, 0.14 * this.volume);

    try {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2400, t);
      filter.Q.setValueAtTime(0.7, t);

      for (let i = 0; i < cycles; i += 1) {
        const offset = t + i * cycle;
        osc.frequency.setValueAtTime(620, offset);
        osc.frequency.linearRampToValueAtTime(980, offset + cycle * 0.5);
        osc.frequency.linearRampToValueAtTime(620, offset + cycle);
      }

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.04);
      gain.gain.setValueAtTime(peak, t + duration - 0.12);
      gain.gain.linearRampToValueAtTime(0.0001, t + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
      this.track(osc, () => {
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // Узлы уже отключены.
        }
      });
    } catch {
      // Контекст мог быть закрыт при закрытии приложения.
    }
  }
}

export const alarmSound = new AlarmSoundPlayer();
