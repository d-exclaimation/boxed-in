import type { More } from "../../../server/scenarios/revolver.ts";
import { play } from "../sound";
import { wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import { Flood } from "./flood";
import { Gun } from "./gun";

/* How the revolver scenario looks: the gun in the middle. */
type Shown = Partial<Pick<More, "aim" | "pulls">>;

export const revolver = (stage: Stage): Setup => new RevolverSetup(stage);
class RevolverSetup extends Flood {
  private gun = new Gun(this.stage, () => this.stage.holder, (who) => this.stage.hold(who));
  readonly middle = this.gun.model;
  clear() { super.clear(); this.gun.clear(); }
  grip() { return this.gun.grip(); }
  left() { this.gun.aim = null; }
  sync(view: View) {
    const more = view.more as Shown;
    this.gun.aim = more.aim ?? null;
    this.gun.pulls = more.pulls ?? 0;
    super.sync(view);
  }
  cue(seat: Seat) { return this.gun.cue(seat); }

  async show(one: Happening, hooks: Hooks) {
    switch (one.kind) {
      case "shot": return this.gun.fire(one as unknown as { who: string; at: string; live: boolean }, hooks);
      case "aim": return this.gun.aims(one, hooks);
      case "reload":
        hooks.said();
        this.gun.sinking = true;
        play("sink");
        await wait(900);
        play("spin");
        await wait(500);
        this.gun.sinking = false;
        return wait(700);
      default: return super.show(one, hooks);
    }
  }
  update(dt: number) { super.update(dt); this.gun.update(dt); }
}
