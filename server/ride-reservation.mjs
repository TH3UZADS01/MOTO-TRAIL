export const reservationMs = 300_000;

// The return point follows plausible travel from the last accepted position.
// A resume request itself never supplies a position, wallet or inventory.
export function trackReturnPoint(member, state, now) {
  const previous = member.returnState ?? member.state;
  const elapsed = Math.max(0, (now - (member.trackedAt ?? now)) / 1000);
  const budget = Math.min(215, (member.travelBudget ?? 22) + elapsed * 105);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y);
  const travel = distance(state, previous);
  member.trackedAt = now;
  member.travelBudget = budget;
  if (travel > budget) return;
  if (state.walker && !member.passengerOf) {
    const walk = distance(state.walker, previous.walker ?? state);
    const walkingBudget = Math.min(35, (member.walkBudget ?? 3) + elapsed * 12);
    member.walkBudget = walkingBudget;
    if (walk > walkingBudget) return;
    member.walkBudget -= walk;
  } else member.walkBudget = 3;
  member.travelBudget -= travel;
  member.returnState = state;
}

export function parkedState(member) {
  return {...(member.returnState ?? member.state), sequence: -1, speed: 0,
    frontWheelSpeed: 0, rearWheelSpeed: 0, verticalVelocity: 0, landingImpact: 0,
    airborne: false, wheelie: 0, bodyLean: 0, braking: false, drifting: false,
    burnoutSpeed: 0, hornHeld: false, clutchLever:undefined, frontBrake:undefined};
}

export function checkpoint(value) {
  if (!value || !Number.isFinite(value.fuel) || value.fuel < 0 || value.fuel > 30) return;
  const condition = {};
  for (const key of ['motor', 'freios', 'pneus', 'forkCondition']) {
    if (!Number.isFinite(value.condition?.[key]) || value.condition[key] < 0 || value.condition[key] > 100) return;
    condition[key] = value.condition[key];
  }
  const job = value.job;
  if (job !== null && (!job || typeof job.id !== 'string' || !/^[\w-]{1,64}$/.test(job.id) ||
      typeof job.pickup !== 'boolean' || !Number.isFinite(job.kg) || job.kg < 0 || job.kg > 1000)) return;
  return {fuel:value.fuel, condition, job:job && {id:job.id, pickup:job.pickup, kg:job.kg}};
}
