import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const container = document.getElementById("cup-3d-container");
const loaderEl = document.getElementById("cup-3d-loader");
const hintEl = document.getElementById("cup-3d-hint");

// Warn clearly if opened directly via file:// (browsers block GLB fetch over file://)
if (window.location.protocol === "file:") {
  loaderEl.innerHTML =
    "<span>Run a local server (e.g. <code>python -m http.server 8000</code>) to view the 3D cup.</span>";
}

// Scene & Camera
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  36,
  Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
  0.1,
  100
);
camera.position.set(0, 0.0, 6.2);

// Renderer (transparent background so the organic brown SVG blobs show behind the cup)
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// Soft Studio Environment Reflections
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

// Warm Cafe Studio Lighting
const hemiLight = new THREE.HemisphereLight(0xfff6e8, 0x7c4f31, 0.9);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff3df, 1.45);
keyLight.position.set(-3.5, 5.5, 5.0);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffe9cf, 0.65);
fillLight.position.set(4.5, 1.5, 3.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xfff1dc, 0.8);
rimLight.position.set(1.5, 4.0, -4.5);
scene.add(rimLight);

// Pivot group that we rotate with mouse drag & spring back to rest
const pivot = new THREE.Group();
scene.add(pivot);

// Resting orientation (slight iconic clockwise tilt like the hero mockup)
const REST_ROT_X = 0.3;
const REST_ROT_Y = 0.0;
const REST_ROT_Z = -0.2;

let currentRotX = REST_ROT_X;
let currentRotY = REST_ROT_Y;
let currentRotZ = REST_ROT_Z;

let targetRotX = REST_ROT_X;
let targetRotY = REST_ROT_Y;

pivot.rotation.set(currentRotX, currentRotY, currentRotZ);

// Load the user's 3D GLB model
const gltfLoader = new GLTFLoader();
gltfLoader.load(
  "assets/models/overflow3D.glb",
  (gltf) => {
    const model = gltf.scene;

    // Normalize scale & center the model around (0, 0, 0)
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 2.2 / maxDim;
    model.scale.setScalar(scale);

    model.position.set(
      -center.x * scale + -0.5,
      -center.y * scale - 0.4,
      -center.z * scale
    );

    pivot.add(model);
    loaderEl.classList.add("is-hidden");
    hintEl.classList.add("is-visible");
  },
  undefined,
  (err) => {
    console.error("Failed to load overflow3D.glb:", err);
    if (window.location.protocol !== "file:") {
      loaderEl.innerHTML = "<span>Could not load 3D model.</span>";
    }
  }
);

// Drag Interaction State
let isDragging = false;
let lastX = 0;
let lastY = 0;
let hasInteracted = false;

const MIN_PITCH = -1.15;
const MAX_PITCH = 1.15;
const DRAG_SENSITIVITY_Y = 0.0085;
const DRAG_SENSITIVITY_X = 0.0065;

function normalizeAngleDelta(angle, target) {
  let diff = (angle - target) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return target + diff;
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  isDragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  targetRotX = currentRotX;
  targetRotY = currentRotY;
  container.classList.add("is-dragging");
  renderer.domElement.setPointerCapture(e.pointerId);

  if (!hasInteracted) {
    hasInteracted = true;
    hintEl.classList.remove("is-visible");
  }
});

renderer.domElement.addEventListener("pointermove", (e) => {
  if (!isDragging) return;

  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;

  targetRotY += dx * DRAG_SENSITIVITY_Y;
  targetRotX = Math.max(
    MIN_PITCH,
    Math.min(MAX_PITCH, targetRotX + dy * DRAG_SENSITIVITY_X)
  );
});

function endDrag(e) {
  if (!isDragging) return;
  isDragging = false;
  container.classList.remove("is-dragging");

  if (e && renderer.domElement.hasPointerCapture(e.pointerId)) {
    renderer.domElement.releasePointerCapture(e.pointerId);
  }

  // Wrap currentRotY to the shortest angular distance from REST_ROT_Y
  // so it gracefully snaps back the short way rather than unwinding multiple spins
  currentRotY = normalizeAngleDelta(currentRotY, REST_ROT_Y);
  targetRotX = REST_ROT_X;
  targetRotY = REST_ROT_Y;
}

renderer.domElement.addEventListener("pointerup", endDrag);
renderer.domElement.addEventListener("pointercancel", endDrag);

// Responsive Resize Observer
const resizeObserver = new ResizeObserver(() => {
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
});
resizeObserver.observe(container);

// Animation Loop: snappy while dragging, slow graceful snap-back when released
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (isDragging) {
    // Responsive follow while mouse is dragging
    const dragFactor = 1 - Math.exp(-16 * dt);
    currentRotX += (targetRotX - currentRotX) * dragFactor;
    currentRotY += (targetRotY - currentRotY) * dragFactor;
    currentRotZ += (0 - currentRotZ) * (1 - Math.exp(-8 * dt));
  } else {
    // Slow, smooth snap-back to original resting position
    const snapFactor = 1 - Math.exp(-2.1 * dt);
    currentRotX += (REST_ROT_X - currentRotX) * snapFactor;
    currentRotY += (REST_ROT_Y - currentRotY) * snapFactor;
    currentRotZ += (REST_ROT_Z - currentRotZ) * snapFactor;
  }

  pivot.rotation.set(currentRotX, currentRotY, currentRotZ);

  // Subtle idle breathing float
  pivot.position.y = Math.sin(elapsed * 1.4) * 0.045;

  renderer.render(scene, camera);
}

animate();
