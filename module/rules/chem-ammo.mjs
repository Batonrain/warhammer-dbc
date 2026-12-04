// module/rules/chem-ammo.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Фторированное (core стр. 206) и Химпак (core стр. 204) — чистые правила.
//
//  Фторированное: «Дешёвое, но токсичное плазменное топливо. При Перегреве и при
//  Перезарядке центрирует на операторе облако ядовитого газа (Газ (Контакт)):
//  Blast (2), Smoke (2), Toxic (3).»
//
//  Химпак: «Химическая одноразовая батарея… Не может быть перезаряжена. Если
//  батарея разряжена хотя бы на 50%, ее можно метнуть как гранату с профилем
//  2d10+3 E Dmg, Pen 2, Blast 3, Toxic (0), но при Клине оружия такая
//  полуразряженная батарея взрывается с тем же профилем и делает оружие
//  бесполезным, пока его не починят сменой работы (без теста).»
//
//  Батарея в оружии — это его магазин (system.magazineCur/Max) при
//  system.loadedAmmoId = предмет-Химпак; «разряжена на 50%» — в магазине не
//  больше половины ёмкости. Взрыв при Клине — с центром на стрелке [допущение].
//
//  Чистый модуль: без Foundry.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
export const FLUORINATED_FLAG = "fluorinated";
export const CHEMPACK_FLAG = "chempack";
export const FLUOR_CLOUD = Object.freeze({ blast: 2, smoke: 2, toxic: 3 });
export const CHEMPACK_BLAST = Object.freeze({ damage: "2d10+3", damageType: "energy", penetration: 2, blast: 3, toxic: 0 });

export const isFluorinated = ammo => !!ammo?.flags?.[NS]?.[FLUORINATED_FLAG];
export const isChempack = ammo => !!ammo?.flags?.[NS]?.[CHEMPACK_FLAG];

/** Заряженный в оружие боеприпас (предмет актора) или null. */
export function loadedAmmoOf(weapon) {
  const id = weapon?.system?.loadedAmmoId;
  return id ? (weapon.parent?.items?.get?.(id) ?? [...(weapon.parent?.items ?? [])].find(i => i?.id === id) ?? null) : null;
}

/** Разряжена хотя бы на 50%: в магазине не больше половины ёмкости. */
export function chempackHalfSpent(cur, max) {
  const m = Number(max) || 0;
  return m > 0 && (Number(cur) || 0) <= m / 2;
}

/** Взорвётся ли Химпак при Клине этого оружия (до порчи патронов Клином). */
export function chempackJamExplodes(weapon) {
  const sys = weapon?.system ?? {};
  return isChempack(loadedAmmoOf(weapon)) && chempackHalfSpent(sys.magazineCur, sys.magazineMax);
}

/** Свойства попадания облака/взрыва для кнопок эффекта (Smoke и Blast — зона, не эффект). */
export const fluorEffectProps = () => [{ key: "toxic", rating: FLUOR_CLOUD.toxic }];
export const chempackEffectProps = () => [{ key: "toxic", rating: CHEMPACK_BLAST.toxic }];
