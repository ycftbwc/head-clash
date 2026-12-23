import type { PlayerInput } from './types';

export class InputManager {
  private pressed = new Set<string>();
  private jumpEdgeP1 = false;
  private jumpEdgeP2 = false;
  private lowKickEdgeP1 = false;
  private highKickEdgeP1 = false;
  private lowKickEdgeP2 = false;
  private highKickEdgeP2 = false;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    const wasDown = this.pressed.has(code);
    this.pressed.add(code);

    if (!wasDown) {
      // P1 triggers (WASD + F/C/Z/Space & G/V/X)
      if (code === 'KeyW') this.jumpEdgeP1 = true;
      if (code === 'KeyF' || code === 'KeyC' || code === 'KeyZ' || code === 'Space') {
        this.lowKickEdgeP1 = true;
      }
      if (code === 'KeyG' || code === 'KeyV' || code === 'KeyX') {
        this.highKickEdgeP1 = true;
      }

      // P2 triggers (Arrows + K/, & L/.)
      if (code === 'ArrowUp') this.jumpEdgeP2 = true;
      if (code === 'KeyK' || code === 'Comma') this.lowKickEdgeP2 = true;
      if (code === 'KeyL' || code === 'Period') this.highKickEdgeP2 = true;
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.pressed.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.pressed.clear();
  };

  public attach(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  /**
   * Sample P1 input.
   * When allowArrows is true (1P vs AI mode), Arrow keys + K/L/,/. also control P1 seamlessly!
   */
  public sampleP1(allowArrows = false): PlayerInput {
    const left =
      this.pressed.has('KeyA') || (allowArrows && this.pressed.has('ArrowLeft'));
    const right =
      this.pressed.has('KeyD') || (allowArrows && this.pressed.has('ArrowRight'));
    const jump =
      this.pressed.has('KeyW') ||
      this.jumpEdgeP1 ||
      (allowArrows && (this.pressed.has('ArrowUp') || this.jumpEdgeP2));
    const lowKick =
      this.pressed.has('KeyF') ||
      this.pressed.has('KeyC') ||
      this.pressed.has('KeyZ') ||
      this.pressed.has('Space') ||
      this.lowKickEdgeP1 ||
      (allowArrows && (this.pressed.has('KeyK') || this.pressed.has('Comma') || this.lowKickEdgeP2));
    const highKick =
      this.pressed.has('KeyG') ||
      this.pressed.has('KeyV') ||
      this.pressed.has('KeyX') ||
      this.highKickEdgeP1 ||
      (allowArrows &&
        (this.pressed.has('KeyL') ||
          this.pressed.has('Period') ||
          this.pressed.has('ArrowDown') ||
          this.pressed.has('ShiftLeft') ||
          this.pressed.has('ShiftRight') ||
          this.highKickEdgeP2));

    this.jumpEdgeP1 = false;
    this.lowKickEdgeP1 = false;
    this.highKickEdgeP1 = false;
    if (allowArrows) {
      this.jumpEdgeP2 = false;
      this.lowKickEdgeP2 = false;
      this.highKickEdgeP2 = false;
    }

    return { left, right, jump, lowKick, highKick };
  }

  public sampleP2(): PlayerInput {
    const input: PlayerInput = {
      left: this.pressed.has('ArrowLeft'),
      right: this.pressed.has('ArrowRight'),
      jump: this.pressed.has('ArrowUp') || this.jumpEdgeP2,
      lowKick: this.pressed.has('KeyK') || this.pressed.has('Comma') || this.lowKickEdgeP2,
      highKick: this.pressed.has('KeyL') || this.pressed.has('Period') || this.highKickEdgeP2,
    };
    this.jumpEdgeP2 = false;
    this.lowKickEdgeP2 = false;
    this.highKickEdgeP2 = false;
    return input;
  }
}
