import type { StepSensorStatus } from '../types/nova';

export type StepListener = (totalSteps: number) => void;
export type StepStatusListener = (status: StepSensorStatus) => void;

/**
 * Real DeviceMotion accelerometer step detector.
 * Uses gravity low-pass filter, magnitude peak thresholding, and refractory cooldown
 * to prevent double counting. Explicitly reports sensor availability honestly.
 */
export class StepTracker {
  private listening = false;
  private gravity = 9.81;
  private lastMagnitude = 0;
  private lastStepTime = 0;
  private stepCount = 0;
  private peakArmed = false;
  private status: StepSensorStatus = 'idle';
  private onStep: StepListener;
  private onStatus: StepStatusListener;

  constructor(onStep: StepListener, onStatus: StepStatusListener) {
    this.onStep = onStep;
    this.onStatus = onStatus;
  }

  static isSupported(): boolean {
    return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
  }

  static requiresExplicitPermission(): boolean {
    if (typeof window === 'undefined') return false;
    const dme = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    return typeof dme?.requestPermission === 'function';
  }

  async requestPermission(): Promise<StepSensorStatus> {
    if (!StepTracker.isSupported()) {
      this.setStatus('unavailable');
      return 'unavailable';
    }
    const dme = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dme.requestPermission === 'function') {
      try {
        const result = await dme.requestPermission();
        if (result === 'granted') {
          return 'idle';
        }
        this.setStatus('denied');
        return 'denied';
      } catch {
        this.setStatus('denied');
        return 'denied';
      }
    }
    return 'idle';
  }

  private setStatus(status: StepSensorStatus) {
    this.status = status;
    this.onStatus(status);
  }

  start(initialSteps = 0) {
    if (!StepTracker.isSupported()) {
      this.setStatus('unavailable');
      return;
    }
    this.stepCount = initialSteps;
    if (this.listening) return;

    this.listening = true;
    this.lastStepTime = performance.now();
    this.peakArmed = false;
    this.setStatus('active');
    window.addEventListener('devicemotion', this.handleMotion, { passive: true });
  }

  pause() {
    if (!this.listening) return;
    this.listening = false;
    window.removeEventListener('devicemotion', this.handleMotion);
    this.setStatus('idle');
  }

  stop() {
    this.pause();
  }

  getStatus(): StepSensorStatus {
    return this.status;
  }

  getSteps(): number {
    return this.stepCount;
  }

  private handleMotion = (event: DeviceMotionEvent) => {
    const accG = event.accelerationIncludingGravity;
    const acc = event.acceleration;
    let linearMag = 0;

    if (acc && acc.x !== null && acc.y !== null && acc.z !== null) {
      linearMag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
    } else if (accG && accG.x !== null && accG.y !== null && accG.z !== null) {
      const mag = Math.sqrt(accG.x * accG.x + accG.y * accG.y + accG.z * accG.z);
      // Simple low-pass filter for gravity isolation
      this.gravity = 0.85 * this.gravity + 0.15 * mag;
      linearMag = Math.abs(mag - this.gravity);
    } else {
      return;
    }

    const now = performance.now();
    const thresholdHigh = 2.1; // m/s^2 peak for real walking/running stride
    const thresholdLow = 0.9;
    const minIntervalMs = 310; // prevents double counting a single foot strike

    if (linearMag > thresholdHigh && this.lastMagnitude <= thresholdHigh) {
      this.peakArmed = true;
    }

    if (this.peakArmed && linearMag < thresholdLow && now - this.lastStepTime > minIntervalMs) {
      this.peakArmed = false;
      this.lastStepTime = now;
      this.stepCount += 1;
      this.onStep(this.stepCount);
    }

    this.lastMagnitude = linearMag;
  };
}
