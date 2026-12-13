// ================================================================ BX: vehicles come back onto their wheels
// A car, tank or plane that ends up on its side or its roof on land (rough ground, a bad landing, a blast) and has
// come to rest rolls back upright after two seconds, the way the boats already do on water. Only the vehicles this
// machine runs the physics for (not other players' copies online).
BX.register({
  name: 'upright',
  update(dt) {
    if (!window.VEH || !VEH.list) return;
    for (const v of VEH.list) {
      const ph = v.def.phys;
      if (v.dead || v.remote || !(ph === 'wheeled' || ph === 'tracked' || ph === 'plane')) continue;
      const st = v.state, up = v.up(st._upV || (st._upV = new THREE.Vector3())).y;
      const still = v.vel.lengthSq() < 4 && v.angVel.lengthSq() < 1;
      st.tipT = up < 0.45 && still ? (st.tipT || 0) + dt : 0;
      if (st.tipT > 2) {
        const yaw = v.yaw !== undefined ? v.yaw : 0, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
        v.quat.slerp(q, Math.min(1, dt * 3)); v.angVel.set(0, 0, 0);
        if (v.up(st._upV).y > 0.97) { v.quat.copy(q); v.pos.y += 0.6; v.vel.set(0, 0, 0); st.tipT = 0; if (v.asleep !== undefined) v.asleep = false; }
      }
    }
  },
});
