// Small paper-model landmarks, one merged geometry per type. Unit: about 1 tall, base at y = 0.
import { BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const box = (w, h, d, x = 0, y = 0, z = 0) => new BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const cyl = (r1, r2, h, x = 0, y = 0, z = 0, n = 12) => new CylinderGeometry(r1, r2, h, n).translate(x, y + h / 2, z);
const cone = (r, h, x = 0, y = 0, z = 0, n = 12) => new ConeGeometry(r, h, n).translate(x, y + h / 2, z);
const pyr = (r, h, x = 0, y = 0, z = 0) => new ConeGeometry(r, h, 4).rotateY(Math.PI / 4).translate(x, y + h / 2, z);
const ball = (r, x, y, z = 0) => new SphereGeometry(r, 14, 10).translate(x, y, z);
const M = parts => mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
const four = f => [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => f(a, b));

export const models = {
  skyline: () => M([box(.24, .95, .24, 0, 0, 0), box(.2, .62, .22, -.3, 0, .05), box(.22, .74, .2, .28, 0, -.08), box(.2, .42, .2, .1, 0, .32), box(.22, .5, .2, -.16, 0, -.32), box(.18, .3, .18, .42, 0, .24), box(.04, .2, .04, 0, .95, 0)]),
  tower: () => M([cyl(.05, .24, .85, 0, 0, 0, 4), cyl(.17, .1, .1, 0, .72, 0, 8), cone(.05, .4, 0, .82, 0, 6), box(.62, .08, .62)]),
  dome: () => M([box(.95, .1, .95), box(.56, .34, .56, 0, .1), cyl(.2, .2, .1, 0, .44), ball(.25, 0, .66), cone(.05, .22, 0, .88), ...four((a, b) => [cyl(.04, .055, .72, a * .42, .1, b * .42, 8), ball(.055, a * .42, .85, b * .42)])]),
  gopuram: () => M([box(.8, .16, .62), ...[0, 1, 2, 3, 4].map(i => box(.68 - i * .11, .15, .5 - i * .08, 0, .16 + i * .16)), cyl(.09, .09, .3, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(.15, 1.02, 0)]),
  pagoda: () => M([box(.8, .1, .8), ...[0, 1, 2].flatMap(i => [box(.46 - i * .1, .24, .46 - i * .1, 0, .1 + i * .3), pyr(.52 - i * .1, .16, 0, .3 + i * .3)]), cone(.03, .24, 0, 1.02)]),
  torii: () => M([cyl(.055, .065, .8, -.3, 0, 0, 8), cyl(.055, .065, .8, .3, 0, 0, 8), box(.78, .07, .09, 0, .58), box(1.02, .1, .15, 0, .8), box(.08, .16, .07, 0, .65)]),
  temple: () => M([box(1, .08, .66), box(.92, .07, .58, 0, .08), ...[-.38, -.19, 0, .19, .38].flatMap(x => [cyl(.045, .05, .42, x, .15, -.22, 8), cyl(.045, .05, .42, x, .15, .22, 8)]), box(.6, .4, .22, 0, .15), box(.94, .08, .58, 0, .57), new CylinderGeometry(.34, .34, .94, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, .5, .98).translate(0, .73, 0)]),
  pyramid: () => M([pyr(.62, .8), pyr(.26, .34, .52, 0, .34), pyr(.18, .24, -.5, 0, .4)]),
  bridge: () => M([box(1.5, .05, .16, 0, .24), box(.08, .9, .2, -.4), box(.08, .9, .2, .4), new TorusGeometry(.4, .022, 6, 16, Math.PI).rotateZ(Math.PI).scale(1, 1.45, 1).translate(0, .88, 0), box(.5, .03, .03, -.6, .55).rotateZ(0)]),
  statue: () => M([pyr(.5, .38), box(.2, .16, .2, 0, .3), cyl(.07, .12, .44, 0, .44, 0, 8), box(.66, .08, .09, 0, .74), ball(.075, 0, .96)]),
  castle: () => M([box(.8, .34, .62), ...four((a, b) => [cyl(.12, .13, .56, a * .4, 0, b * .31, 10), cone(.15, .24, a * .4, .56, b * .31, 10)]), box(.3, .66, .3), pyr(.25, .22, 0, .66)]),
  church: () => M([box(.32, .42, .8, 0, 0, .1), pyr(.23, .2, 0, .42, .1), box(.18, .66, .18, -.15, 0, -.34), box(.18, .66, .18, .15, 0, -.34), pyr(.14, .48, -.15, .66, -.34), pyr(.14, .48, .15, .66, -.34), box(.66, .36, .2, 0, 0, .12)]),
  arch: () => M([box(.24, .72, .34, -.3), box(.24, .72, .34, .3), box(.9, .2, .4, 0, .66), box(.62, .12, .3, 0, .86)]),
  arena: () => M([cyl(.55, .57, .16, 0, 0, 0, 24), new CylinderGeometry(.54, .54, .4, 24, 1, true).translate(0, .34, 0), new CylinderGeometry(.36, .36, .24, 24, 1, true).scale(-1, 1, 1).translate(0, .28, 0), ...Array.from({ length: 12 }, (_, i) => box(.07, .56, .07, Math.cos(i * Math.PI / 6) * .55, 0, Math.sin(i * Math.PI / 6) * .55))]),
  stones: () => M([0, 1, 2, 3, 4, 5].flatMap(i => { const a = i * Math.PI / 3; return [box(.13, .52, .1, -.13).rotateY(a), box(.13, .52, .1, .13).rotateY(a), box(.46, .1, .12, 0, .52).rotateY(a)].map(g => g.translate(Math.sin(a) * .46, 0, Math.cos(a) * .46)); })),
  mountain: () => M([cone(.52, .92, 0, 0, 0, 6), cone(.36, .56, .42, 0, .16, 5), cone(.32, .42, -.4, 0, .22, 5)]),
  opera: () => M([box(1.1, .1, .6), ...[-.34, -.06, .22].map((x, i) => cone(.2, .62 - i * .08, 0, 0, 0, 3).rotateZ(-.45).translate(x, .08, 0)), cone(.14, .34, .42, .1, 0, 3)]),
  airport: () => M([box(1, .05, .5), box(.6, .16, .16, 0, .05, .12), cyl(.045, .06, .6, .34, .05, -.1, 8), cyl(.13, .09, .14, .34, .65, -.1, 8)]),
};
