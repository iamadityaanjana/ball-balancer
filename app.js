import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import * as CANNON from 'https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js';

const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1326);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 5.2, 6.4);
camera.lookAt(0, 0.4, 0);

function resizeRenderer() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

scene.add(new THREE.AmbientLight(0xffffff, 0.45));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(4, 6, 2);
dirLight.castShadow = true;
scene.add(dirLight);

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
world.defaultContactMaterial.friction = 0.35;
world.defaultContactMaterial.restitution = 0.15;
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;

const groundBody = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

const groundMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1.0 })
);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.position.y = -0.03;
groundMesh.receiveShadow = true;
scene.add(groundMesh);

const platform = {
  size: 4,
  thickness: 0.25,
  y: 1.3,
};

const platformBody = new CANNON.Body({
  mass: 0,
  type: CANNON.Body.KINEMATIC,
  shape: new CANNON.Box(new CANNON.Vec3(platform.size / 2, platform.thickness / 2, platform.size / 2)),
  position: new CANNON.Vec3(0, platform.y, 0),
});
world.addBody(platformBody);

const platformMesh = new THREE.Mesh(
  new THREE.BoxGeometry(platform.size, platform.thickness, platform.size),
  new THREE.MeshStandardMaterial({ color: 0x2e3a67, roughness: 0.55, metalness: 0.2 })
);
platformMesh.castShadow = true;
platformMesh.receiveShadow = true;
scene.add(platformMesh);

const axisHelper = new THREE.AxesHelper(2.2);
axisHelper.position.set(0, platform.y + 0.25, 0);
scene.add(axisHelper);

const ballRadius = 0.22;
const ballBody = new CANNON.Body({
  mass: 0.75,
  shape: new CANNON.Sphere(ballRadius),
  position: new CANNON.Vec3(0.75, platform.y + 0.8, -0.65),
  material: new CANNON.Material('ball'),
  linearDamping: 0.08,
  angularDamping: 0.1,
});
world.addBody(ballBody);

const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(ballRadius, 40, 40),
  new THREE.MeshStandardMaterial({ color: 0xff6e5b, roughness: 0.4, metalness: 0.05 })
);
ballMesh.castShadow = true;
scene.add(ballMesh);

const edgeHeight = 0.16;
const edgeThickness = 0.06;
const edgeMat = new THREE.MeshStandardMaterial({ color: 0x5d73b7, roughness: 0.6 });
const edges = [];

const edgeData = [
  { sx: platform.size, sz: edgeThickness, x: 0, z: platform.size / 2 },
  { sx: platform.size, sz: edgeThickness, x: 0, z: -platform.size / 2 },
  { sx: edgeThickness, sz: platform.size, x: platform.size / 2, z: 0 },
  { sx: edgeThickness, sz: platform.size, x: -platform.size / 2, z: 0 },
];

for (const item of edgeData) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(item.sx, edgeHeight, item.sz), edgeMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({
    mass: 0,
    type: CANNON.Body.KINEMATIC,
    shape: new CANNON.Box(new CANNON.Vec3(item.sx / 2, edgeHeight / 2, item.sz / 2)),
    position: new CANNON.Vec3(0, platform.y, 0),
  });
  world.addBody(body);

  edges.push({ mesh, body, ...item });
}

const ui = {
  targetX: document.querySelector('#targetX'),
  targetZ: document.querySelector('#targetZ'),
  targetXOut: document.querySelector('#targetXOut'),
  targetZOut: document.querySelector('#targetZOut'),
  kp: document.querySelector('#kp'),
  ki: document.querySelector('#ki'),
  kd: document.querySelector('#kd'),
  maxTilt: document.querySelector('#maxTilt'),
  maxTiltOut: document.querySelector('#maxTiltOut'),
  dropBtn: document.querySelector('#dropBtn'),
  centerBtn: document.querySelector('#centerBtn'),
  togglePidBtn: document.querySelector('#togglePidBtn'),
  ballX: document.querySelector('#ballX'),
  ballZ: document.querySelector('#ballZ'),
  tiltX: document.querySelector('#tiltX'),
  tiltZ: document.querySelector('#tiltZ'),
};

const control = {
  target: { x: 0, z: 0 },
  kp: Number(ui.kp.value),
  ki: Number(ui.ki.value),
  kd: Number(ui.kd.value),
  maxTiltDeg: Number(ui.maxTilt.value),
  maxTiltRateDegPerSec: 70,
  enabled: true,
  integral: { x: 0, z: 0 },
  prevError: { x: 0, z: 0 },
  tiltCmd: { x: 0, z: 0 },
  tiltApplied: { x: 0, z: 0 },
};

const tempQuat = new CANNON.Quaternion();
const tempCannonVec = new CANNON.Vec3();
const tempCannonVec2 = new CANNON.Vec3();
const platformTopPoint = new THREE.Vector3();
const platformTopNormal = new THREE.Vector3(0, 1, 0);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function stepToward(current, target, maxDelta) {
  const delta = target - current;
  if (Math.abs(delta) <= maxDelta) {
    return target;
  }
  return current + Math.sign(delta) * maxDelta;
}

function getPlatformTopNormal() {
  const n = platformBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
  return n;
}

function getBallSurfaceYForXZ(x, z) {
  const normal = getPlatformTopNormal();
  const topCenter = platformBody.quaternion.vmult(
    new CANNON.Vec3(0, platform.thickness / 2, 0)
  );
  const p0x = platformBody.position.x + topCenter.x;
  const p0y = platformBody.position.y + topCenter.y;
  const p0z = platformBody.position.z + topCenter.z;

  const ny = Math.abs(normal.y) < 1e-5 ? 1e-5 : normal.y;
  const yOnPlane = p0y - (normal.x * (x - p0x) + normal.z * (z - p0z)) / ny;
  return yOnPlane + ballRadius + 0.008;
}

function randomDrop() {
  const r = 1.3;
  const x = (Math.random() * 2 - 1) * r;
  const z = (Math.random() * 2 - 1) * r;
  ballBody.position.set(x, platform.y + 1.1, z);
  ballBody.velocity.set(0, 0, 0);
  ballBody.angularVelocity.set(0, 0, 0);
  ballBody.wakeUp();
}

function moveBallTo(x, z) {
  const y = getBallSurfaceYForXZ(x, z);
  ballBody.position.set(x, y, z);
  ballBody.velocity.set(0, 0, 0);
  ballBody.angularVelocity.set(0, 0, 0);
  ballBody.wakeUp();
}

function resetIntegrator() {
  control.integral.x = 0;
  control.integral.z = 0;
  control.prevError.x = 0;
  control.prevError.z = 0;
}

for (const slider of [ui.targetX, ui.targetZ]) {
  slider.addEventListener('input', () => {
    control.target.x = Number(ui.targetX.value);
    control.target.z = Number(ui.targetZ.value);
    ui.targetXOut.textContent = control.target.x.toFixed(2);
    ui.targetZOut.textContent = control.target.z.toFixed(2);
  });
}

for (const input of [ui.kp, ui.ki, ui.kd]) {
  input.addEventListener('change', () => {
    control.kp = Number(ui.kp.value);
    control.ki = Number(ui.ki.value);
    control.kd = Number(ui.kd.value);
    resetIntegrator();
  });
}

ui.maxTilt.addEventListener('input', () => {
  control.maxTiltDeg = Number(ui.maxTilt.value);
  ui.maxTiltOut.textContent = String(control.maxTiltDeg);
});

ui.dropBtn.addEventListener('click', randomDrop);
ui.centerBtn.addEventListener('click', () => moveBallTo(0, 0));
ui.togglePidBtn.addEventListener('click', () => {
  control.enabled = !control.enabled;
  ui.togglePidBtn.textContent = `PID: ${control.enabled ? 'ON' : 'OFF'}`;
  if (!control.enabled) {
    control.tiltCmd.x = 0;
    control.tiltCmd.z = 0;
    resetIntegrator();
  }
});

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -platform.y);
const dragPoint = new THREE.Vector3();
let dragging = false;

function updateDragPlaneFromPlatform() {
  tempCannonVec.set(0, 1, 0);
  const n = platformBody.quaternion.vmult(tempCannonVec, tempCannonVec2);
  platformTopNormal.set(n.x, n.y, n.z).normalize();

  const topCenter = platformBody.quaternion.vmult(new CANNON.Vec3(0, platform.thickness / 2, 0));
  platformTopPoint.set(
    platformBody.position.x + topCenter.x,
    platformBody.position.y + topCenter.y,
    platformBody.position.z + topCenter.z
  );

  dragPlane.setFromNormalAndCoplanarPoint(platformTopNormal, platformTopPoint);
}

function setMouseNdc(event) {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('pointerdown', (event) => {
  setMouseNdc(event);
  raycaster.setFromCamera(mouse, camera);
  updateDragPlaneFromPlatform();
  const hit = raycaster.intersectObject(ballMesh);
  if (hit.length > 0) {
    dragging = true;
    canvas.setPointerCapture(event.pointerId);
    ballBody.type = CANNON.Body.KINEMATIC;
    ballBody.velocity.set(0, 0, 0);
    ballBody.angularVelocity.set(0, 0, 0);
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (!dragging) {
    return;
  }

  setMouseNdc(event);
  raycaster.setFromCamera(mouse, camera);
  updateDragPlaneFromPlatform();
  if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
    const bound = platform.size / 2 - ballRadius - 0.08;
    const x = clamp(dragPoint.x, -bound, bound);
    const z = clamp(dragPoint.z, -bound, bound);
    moveBallTo(x, z);
  }
});

function endDrag(event) {
  if (!dragging) {
    return;
  }

  dragging = false;
  canvas.releasePointerCapture(event.pointerId);
  moveBallTo(ballBody.position.x, ballBody.position.z);
  ballBody.type = CANNON.Body.DYNAMIC;
  ballBody.updateMassProperties();
  ballBody.wakeUp();
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('lostpointercapture', () => {
  if (!dragging) {
    return;
  }
  dragging = false;
  moveBallTo(ballBody.position.x, ballBody.position.z);
  ballBody.type = CANNON.Body.DYNAMIC;
  ballBody.updateMassProperties();
  ballBody.wakeUp();
});

const sim = {
  lastTime: performance.now() / 1000,
  accumulator: 0,
  fixedDt: 1 / 120,
};

function updatePid(dt) {
  if (!control.enabled || dragging) {
    control.tiltCmd.x *= 0.92;
    control.tiltCmd.z *= 0.92;
    return;
  }

  const errorX = control.target.x - ballBody.position.x;
  const errorZ = control.target.z - ballBody.position.z;

  control.integral.x = clamp(control.integral.x + errorX * dt, -2.5, 2.5);
  control.integral.z = clamp(control.integral.z + errorZ * dt, -2.5, 2.5);

  const derivX = (errorX - control.prevError.x) / Math.max(dt, 1e-5);
  const derivZ = (errorZ - control.prevError.z) / Math.max(dt, 1e-5);
  control.prevError.x = errorX;
  control.prevError.z = errorZ;

  const cmdX =
    control.kp * errorX +
    control.ki * control.integral.x +
    control.kd * derivX;
  const cmdZ =
    control.kp * errorZ +
    control.ki * control.integral.z +
    control.kd * derivZ;

  const maxTilt = THREE.MathUtils.degToRad(control.maxTiltDeg);
  control.tiltCmd.x = clamp(cmdZ * 0.03, -maxTilt, maxTilt);
  control.tiltCmd.z = clamp(-cmdX * 0.03, -maxTilt, maxTilt);
}

function updatePlatformTransform(dt) {
  const maxStep = THREE.MathUtils.degToRad(control.maxTiltRateDegPerSec) * dt;
  control.tiltApplied.x = stepToward(control.tiltApplied.x, control.tiltCmd.x, maxStep);
  control.tiltApplied.z = stepToward(control.tiltApplied.z, control.tiltCmd.z, maxStep);

  tempQuat.setFromEuler(control.tiltApplied.x, 0, control.tiltApplied.z, 'XYZ');
  platformBody.position.set(0, platform.y, 0);
  platformBody.quaternion.copy(tempQuat);
  platformBody.angularVelocity.set(0, 0, 0);
  platformBody.velocity.set(0, 0, 0);

  platformMesh.position.copy(platformBody.position);
  platformMesh.quaternion.copy(platformBody.quaternion);

  for (const edge of edges) {
    const local = new CANNON.Vec3(edge.x, platform.thickness / 2 + edgeHeight / 2, edge.z);
    const rotated = platformBody.quaternion.vmult(local);
    edge.mesh.position.set(rotated.x, platform.y + rotated.y, rotated.z);
    edge.mesh.quaternion.copy(platformBody.quaternion);

    edge.body.position.set(rotated.x, platform.y + rotated.y, rotated.z);
    edge.body.quaternion.copy(platformBody.quaternion);
    edge.body.velocity.set(0, 0, 0);
    edge.body.angularVelocity.set(0, 0, 0);
  }
}

function syncMeshes() {
  ballMesh.position.copy(ballBody.position);
  ballMesh.quaternion.copy(ballBody.quaternion);

  ui.ballX.textContent = ballBody.position.x.toFixed(2);
  ui.ballZ.textContent = ballBody.position.z.toFixed(2);
  ui.tiltX.textContent = THREE.MathUtils.radToDeg(control.tiltApplied.x).toFixed(2);
  ui.tiltZ.textContent = THREE.MathUtils.radToDeg(control.tiltApplied.z).toFixed(2);
}

function animate() {
  const now = performance.now() / 1000;
  const frameDt = Math.min(0.033, now - sim.lastTime);
  sim.lastTime = now;

  sim.accumulator += frameDt;
  while (sim.accumulator >= sim.fixedDt) {
    updatePid(sim.fixedDt);
    updatePlatformTransform(sim.fixedDt);
    world.step(sim.fixedDt);
    sim.accumulator -= sim.fixedDt;
  }

  syncMeshes();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', resizeRenderer);

ui.targetXOut.textContent = Number(ui.targetX.value).toFixed(2);
ui.targetZOut.textContent = Number(ui.targetZ.value).toFixed(2);
resizeRenderer();
updatePlatformTransform(sim.fixedDt);
syncMeshes();
animate();
