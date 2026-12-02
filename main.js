// --- 1. ESCENA 3D Y RENDERER ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.FogExp2(0x87ceeb, 0.0018);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1500);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

// Iluminación realista
const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfff5e4, 0.9);
sunLight.position.set(100, 180, 80);
sunLight.castShadow = true;
scene.add(sunLight);

// --- 2. CIRCUITO DE CARRERAS ---
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(2000, 2000),
  new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.9 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Pista ovalada/técnica con pianos
const trackPoints = [
  new THREE.Vector3(0, 0.05, 0),
  new THREE.Vector3(0, 0.05, 220),
  new THREE.Vector3(120, 0.05, 320),
  new THREE.Vector3(280, 0.05, 250),
  new THREE.Vector3(260, 0.05, 60),
  new THREE.Vector3(140, 0.05, -80),
  new THREE.Vector3(0, 0.05, -120)
];
const trackCurve = new THREE.CatmullRomCurve3(trackPoints, true);
const trackGeo = new THREE.TubeGeometry(trackCurve, 200, 12, 2, true);
trackGeo.scale(1, 0.01, 1);
const trackMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.7 });
const trackMesh = new THREE.Mesh(trackGeo, trackMat);
trackMesh.receiveShadow = true;
scene.add(trackMesh);

// --- 3. MODELO 3D DEL AUTO ---
function createCarMesh(colorHex) {
  const carGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();

  // Chasis principal
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.65, 4.4),
    new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.6, roughness: 0.25 })
  );
  chassis.position.y = 0.65;
  chassis.castShadow = true;
  bodyGroup.add(chassis);

  // Cabina
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.55, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8, roughness: 0.1 })
  );
  cabin.position.set(0, 1.15, -0.2);
  bodyGroup.add(cabin);

  // Alerón trasero
  const wing = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.08, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x111111 })
  );
  wing.position.set(0, 1.15, -2.0);
  bodyGroup.add(wing);

  carGroup.add(bodyGroup);
  carGroup.userData.bodyGroup = bodyGroup;

  // 4 Ruedas
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181818 });
  const wheelPositions = [
    [-0.95, 0.35, 1.35], [0.95, 0.35, 1.35],
    [-0.95, 0.35, -1.35], [0.95, 0.35, -1.35]
  ];
  wheelPositions.forEach(p => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(...p);
    carGroup.add(w);
  });

  return carGroup;
}

const myCarMesh = createCarMesh(0xe63946);
scene.add(myCarMesh);

// --- 4. CONTROLES Y CÁMARAS ---
const inputs = { throttle: 0, brake: 0, left: 0, right: 0, handbrake: 0 };
let cameraMode = 0; // 0: Persecución, 1: Capó

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') inputs.throttle = 1;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') inputs.brake = 1;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') inputs.left = 1;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') inputs.right = 1;
  if (e.code === 'Space') inputs.handbrake = 1;
  if (e.code === 'KeyC') cameraMode = (cameraMode + 1) % 2;
  if (e.code === 'KeyR') physics.reset();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') inputs.throttle = 0;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') inputs.brake = 0;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') inputs.left = 0;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') inputs.right = 0;
  if (e.code === 'Space') inputs.handbrake = 0;
});

// --- 5. MULTIJUGADOR P2P (WEBRTC CON PEERJS) ---
const peer = new Peer();
const remoteCars = {};
const connections = [];

peer.on('open', (id) => {
  document.getElementById('my-id').textContent = id;
});

function setupConnection(conn) {
  connections.push(conn);
  document.getElementById('status').textContent = `Conectado (${connections.length} amigo/s en pista)`;

  conn.on('data', (data) => {
    if (!remoteCars[conn.peer]) {
      const friendMesh = createCarMesh(0x3a86ff); // Autos de amigos en azul
      scene.add(friendMesh);
      remoteCars[conn.peer] = friendMesh;
    }
    remoteCars[conn.peer].position.set(data.x, 0, data.z);
    remoteCars[conn.peer].rotation.y = data.heading;
  });

  conn.on('close', () => {
    if (remoteCars[conn.peer]) {
      scene.remove(remoteCars[conn.peer]);
      delete remoteCars[conn.peer];
    }
  });
}

peer.on('connection', setupConnection);

document.getElementById('connect-btn').addEventListener('click', () => {
  const friendId = document.getElementById('peer-id-input').value.trim();
  if (friendId) {
    const conn = peer.connect(friendId);
    conn.on('open', () => setupConnection(conn));
  }
});

// --- 6. BUCLE PRINCIPAL DE SIMULACIÓN (500 Hz FÍSICAS) ---
const physics = new RealisticCarPhysics();
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Sub-steps de físicas a alta frecuencia para precisión realista
  const subSteps = 8;
  const subDt = frameDt / subSteps;
  let telemetry;
  for (let i = 0; i < subSteps; i++) {
    telemetry = physics.update(subDt, inputs);
  }

  // Actualizar posición y suspensión visual del auto
  myCarMesh.position.set(physics.pos.x, 0, physics.pos.z);
  myCarMesh.rotation.y = physics.heading;
  myCarMesh.userData.bodyGroup.rotation.z = telemetry.rollAngle;
  myCarMesh.userData.bodyGroup.rotation.x = telemetry.pitchAngle;

  // Actualizar Cámara
  const sinH = Math.sin(physics.heading);
  const cosH = Math.cos(physics.heading);
  if (cameraMode === 0) {
    const targetCamPos = new THREE.Vector3(physics.pos.x - sinH * 7.5, 2.8, physics.pos.z - cosH * 7.5);
    camera.position.lerp(targetCamPos, 0.15);
    camera.lookAt(physics.pos.x + sinH * 6, 1.0, physics.pos.z + cosH * 6);
  } else {
    camera.position.set(physics.pos.x + sinH * 0.4, 1.35, physics.pos.z + cosH * 0.4);
    camera.lookAt(physics.pos.x + sinH * 20, 1.2, physics.pos.z + cosH * 20);
  }

  // Actualizar HUD
  document.getElementById('speed').innerHTML = `${telemetry.speedKmh} <span style="font-size:1rem">KM/H</span>`;
  document.getElementById('gear').textContent = telemetry.gear;
  document.getElementById('rpm-bar').style.width = `${(telemetry.rpm / 8200) * 100}%`;

  // Enviar posición a amigos conectados
  connections.forEach(conn => {
    if (conn.open) {
      conn.send({ x: physics.pos.x, z: physics.pos.z, heading: physics.heading });
    }
  });

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate(performance.now());
