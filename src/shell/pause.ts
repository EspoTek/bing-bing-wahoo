/** Whether the game is paused, and the news that it no longer is, which goes to exactly one tick. */
export class PauseSwitch {
  private on = false;
  private news = false;

  get paused(): boolean { return this.on; }

  /**
   * Returns false when the game may not pause now: it is paused, or the first tick since the last pause has yet to run.
   * So jump and Esc hit together on the menu mean "go on", not "go on and stop again".
   */
  pause(): boolean {
    if (this.on || this.news) return false;
    this.on = true;
    return true;
  }

  resume(): void {
    this.on = false;
    this.news = true;
  }

  /** For InputFrame.resumed. Once per tick. */
  takeResumed(): boolean {
    const news = this.news;
    this.news = false;
    return news;
  }
}
