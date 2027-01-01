import { play } from "../sound";
import { MIDDLE, V, wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import { Keypad } from "../world/props";
import { Sealed } from "./sealed";

/* How the keypad scenario looks: the keypad, and a sealed note beside everyone's other one. */
const SIZE = 1.35;
export const keypad = (stage: Stage): Setup => new KeypadSetup(stage);
class KeypadSetup extends Sealed {
  readonly middle = new Keypad();
  readonly fixed = true;
  /* The two of them side by side. */
  readonly noteX = -.72;
  private typing = false;
  private last = "";
  constructor(stage: Stage) {
    super(stage);
    this.middle.position.copy(MIDDLE).setY(0);
    this.middle.scale.setScalar(SIZE);
  }
  grip() { return this.middle.position; }
  /* On their own edge of it, clear of the buttons. */
  touch(seat: Seat) { return V(0, Keypad.HIGH * SIZE, 0).addScaledVector(seat.out, 1.02); }
  sync(view: View) {
    super.sync(view);
    if (this.typing) return;
    const code = (view.more as { typed?: { code: string } | null }).typed?.code ?? "";
    if (code !== this.last) { this.last = code; this.middle.show(code); }
  }

  async show(one: Happening, hooks: Hooks) {
    const { stage, middle: pad } = this, seat = one.who ? stage.seats.get(one.who)! : undefined;
    switch (one.kind) {
      case "code": {
        const code = one.code as string, right = !!one.right;
        this.typing = true; this.last = code;
        pad.show("");
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 4);
        seat!.reach = pad.keyAt(Number(code[0]));
        await wait(520);
        for (let i = 0; i < 4; i++) {
          seat!.reach = pad.keyAt(Number(code[i]));
          await wait(130);
          pad.press(Number(code[i])); pad.show(code.slice(0, i + 1));
          play("key", { rate: 1 + i * .02 });
          await wait(210);
        }
        await wait(420);
        play(right ? "right" : "wrong");
        hooks.said();
        for (let i = 0; i < 3; i++) { pad.show(right ? "OPEN" : one.kills ? "SHOCK" : "WRONG", i % 2 === 0); await wait(170); }
        seat!.reach = null;
        await wait(550);
        this.typing = false;
        return;
      }
      default: return super.show(one, hooks);
    }
  }
  update(dt: number) { super.update(dt); this.middle.update(dt); }
}
