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
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Soft Studio Environment Reflections (dispose generator & temp scene after baking)
const roomEnv = new RoomEnvironment();
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
scene.environmentIntensity = 0.14;
roomEnv.dispose();
pmremGenerator.dispose();

// Studio Cafe Lighting: upper-left key -> deep shadow on right side + warm bounce light
const hemiLight = new THREE.HemisphereLight(0xfff5e6, 0x4a2614, 0.15);
scene.add(hemiLight);

// Main key light from upper-left front (casts natural shadow onto the right side of the cup)
const keyLight = new THREE.DirectionalLight(0xfff3e0, 2.35);
keyLight.position.set(-5.0, 4.5, 3.8);
scene.add(keyLight);

// Warm caramel bounce light from lower-right back (softly lifts the right shadow edge & underside)
const bounceLight = new THREE.DirectionalLight(0xe8945a, 0.52);
bounceLight.position.set(4.5, -2.8, -1.8);
scene.add(bounceLight);

// Subtle top-left back rim for silhouette separation
const rimLight = new THREE.DirectionalLight(0xffe9cc, 0.3);
rimLight.position.set(-2.5, 4.5, -4.5);
scene.add(rimLight);

// Cup resting offset (kept on pivot so rotation stays centered on the cup)
const CUP_OFFSET_X = -0.5;
const CUP_OFFSET_Y = -0.1;

// Pivot group that we rotate with mouse drag & spring back to rest
const pivot = new THREE.Group();
pivot.position.set(CUP_OFFSET_X, CUP_OFFSET_Y, 0);
scene.add(pivot);

// Zero-lag procedural contact shadow under the cup (single 2-triangle plane, no shadow-map pass)
function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const cx = size * 0.5;
  const cy = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.48);
  grad.addColorStop(0.0, "rgba(22, 9, 3, 0.62)");
  grad.addColorStop(0.32, "rgba(28, 12, 4, 0.40)");
  grad.addColorStop(0.66, "rgba(36, 16, 6, 0.14)");
  grad.addColorStop(1.0, "rgba(36, 16, 6, 0.0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

const shadowMat = new THREE.MeshBasicMaterial({
  map: createContactShadowTexture(),
  transparent: true,
  depthWrite: false,
  opacity: 0.9,
});
const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
shadowMesh.rotation.x = -Math.PI / 2 + 0.14;
shadowMesh.visible = false;
scene.add(shadowMesh);

let shadowBaseScaleX = 2.0;
let shadowBaseScaleY = 1.6;

// Resting orientation (slight iconic clockwise tilt like the hero mockup)
const REST_ROT_X = 0.1; //tilt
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
      -center.x * scale,
      -center.y * scale,
      -center.z * scale
    );

    // Position the contact shadow directly beneath the cup, nudged right to match the left key light
    const scaledWidth = Math.max(size.x, size.z) * scale;
    const scaledHeight = size.y * scale;
    shadowBaseScaleX = scaledWidth * 1.55;
    shadowBaseScaleY = scaledWidth * 1.25;
    shadowMesh.scale.set(shadowBaseScaleX, shadowBaseScaleY, 1);
    shadowMesh.position.set(
      CUP_OFFSET_X + 0.18,
      CUP_OFFSET_Y - scaledHeight * 0.5 - 0.14,
      -0.1
    );
    shadowMesh.visible = true;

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

// Track whether any part of the 3D cup stage is still inside the viewport
let isCupVisible = true;
function updateCupVisibility() {
  isCupVisible = container.getBoundingClientRect().left < window.innerWidth;
}
window.addEventListener("resize", updateCupVisibility, { passive: true });
updateCupVisibility();

// Responsive Resize Observer
const resizeObserver = new ResizeObserver(() => {
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  updateCupVisibility();
});
resizeObserver.observe(container);

// Animation Loop: snappy while dragging, slow graceful snap-back when released
const clock = new THREE.Clock();
let rafId = null;

function animate() {
  rafId = requestAnimationFrame(animate);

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

  // Subtle idle breathing float + synced ground shadow
  const floatWave = Math.sin(elapsed * 1.4);
  pivot.position.y = CUP_OFFSET_Y + floatWave * 0.045;

  if (shadowMesh.visible) {
    shadowMat.opacity = 0.9 - floatWave * 0.08;
    const s = 1 + floatWave * 0.03;
    shadowMesh.scale.set(shadowBaseScaleX * s, shadowBaseScaleY * s, 1);
  }

  // Skip GPU render pass when the right panel is completely clipped off-screen during narrow resize
  if (isCupVisible) {
    renderer.render(scene, camera);
  }
}

// Pause rendering when tab is hidden to save CPU/GPU
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  } else if (rafId === null) {
    clock.getDelta();
    rafId = requestAnimationFrame(animate);
  }
});

animate();
