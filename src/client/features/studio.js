import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createChair, createDesk, createKeyboard, createLamp, createMonitor, createMouse, createPlant } from '../../demo-setup/models.js';

function makeNoiseTexture(base, seed, planks = false) {
  const canvas = document.createElement('canvas');
  canvas.width = planks ? 512 : 256;
  canvas.height = planks ? 512 : 256;
  const context = canvas.getContext('2d');
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  context.fillStyle = base;
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (planks) {
    const colors = ['#704c32', '#79563a', '#65452f', '#805b3d', '#6b492f'];
    const plankHeight = 36;
    for (let row = 0; row < 7; row += 1) {
      const y = row * plankHeight - 4;
      const offset = row % 2 ? -48 : 0;
      for (let x = offset; x < canvas.width; x += 128) {
        context.fillStyle = colors[Math.floor(random() * colors.length)];
        context.fillRect(x + 1, y + 1, 126, plankHeight - 3);
        context.fillStyle = 'rgba(37,24,16,.34)';
        context.fillRect(x + 2, y + plankHeight - 3, 125, 2);
        context.fillRect(x + 126, y + 2, 1, plankHeight - 5);
        context.strokeStyle = 'rgba(224,190,147,.12)';
        context.lineWidth = 1;
        for (let mark = 0; mark < 4; mark += 1) {
          const sx = x + random() * 125;
          context.beginPath(); context.moveTo(sx, y + 8); context.bezierCurveTo(sx - 9, y + 28, sx + 8, y + 47, sx - 5, y + 72); context.stroke();
        }
      }
    }
  }
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const grit = (random() - 0.5) * (planks ? 16 : 22);
    image.data[i] = Math.max(0, Math.min(255, image.data[i] + grit));
    image.data[i + 1] = Math.max(0, Math.min(255, image.data[i + 1] + grit));
    image.data[i + 2] = Math.max(0, Math.min(255, image.data[i + 2] + grit));
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeRoom(scene) {
  const wallColor = new THREE.Color('#e8e2d5');
  const wallMap = makeNoiseTexture('#e8e2d5', 45);
  const bumpMap = makeNoiseTexture('#808080', 811);
  const wallMaterial = new THREE.MeshStandardMaterial({
    color: wallColor,
    map: wallMap,
    bumpMap,
    bumpScale: 0.012,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const floorMap = makeNoiseTexture('#704c32', 91, true);
  floorMap.repeat.set(2, 2);
  const floorMaterial = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.76, color: '#ffffff' });

  const room = new THREE.Group();
  room.name = 'Phòng tường ngà';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.6), floorMaterial);
  floor.name = 'Sàn gỗ'; floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0.15); floor.receiveShadow = true; room.add(floor);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 3.2), wallMaterial);
  backWall.name = 'Tường sau'; backWall.position.set(0, 1.6, -2.65); backWall.receiveShadow = true; room.add(backWall);
  const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.2), wallMaterial);
  sideWall.name = 'Tường bên'; sideWall.rotation.y = Math.PI / 2; sideWall.position.set(-2.9, 1.6, 0.15); sideWall.receiveShadow = true; room.add(sideWall);
  const trimMaterial = new THREE.MeshStandardMaterial({ color: '#d7cdbc', roughness: 0.75 });
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.12, 0.055), trimMaterial);
  backTrim.name = 'Len chân tường sau'; backTrim.position.set(0, 0.06, -2.61); backTrim.castShadow = true; room.add(backTrim);
  const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 5.6), trimMaterial);
  sideTrim.name = 'Len chân tường bên'; sideTrim.position.set(-2.86, 0.06, 0.15); sideTrim.castShadow = true; room.add(sideTrim);
  scene.add(room);
}

export function initializeStudio() {
  const stage = document.querySelector('#stage');
  const status = document.querySelector('#stage-status');
  const objectList = document.querySelector('#object-list');
  const mobileControls = document.querySelector('#mobile-controls');
  const viewButtons = [...document.querySelectorAll('.view-button')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (!stage) return () => {};

  let animationId = 0;
  let transition = 0;
  let observer = null;
  let mutationObserver = null;
  let renderer = null;
  let controls = null;

  try {
    const scene = new THREE.Scene();
    function updateThemeColors() {
      const isDark = document.documentElement.dataset.theme === 'dark' ||
        (!document.documentElement.dataset.theme && window.matchMedia('(prefers-color-scheme: dark)').matches);
      const bgColor = isDark ? '#141414' : '#f8f8f8';
      scene.background = new THREE.Color(bgColor);
      scene.fog = new THREE.Fog(bgColor, 10, 22);
    }
    updateThemeColors();
    try {
      mutationObserver = new MutationObserver(updateThemeColors);
      mutationObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch {}
    makeRoom(scene);

    const fill = new THREE.HemisphereLight('#fffaf0', '#91816d', 2.05);
    scene.add(fill);
    const sun = new THREE.DirectionalLight('#fff4df', 3.1);
    sun.position.set(3.8, 6.5, 4.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -5; sun.shadow.camera.right = 5; sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -4;
    sun.shadow.bias = -0.00035;
    scene.add(sun);
    const soft = new THREE.DirectionalLight('#e2e8ee', 0.8);
    soft.position.set(-3, 3.5, -1);
    scene.add(soft);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 70);
    camera.position.set(3.75, 3.35, 3.65);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.setAttribute('aria-label', 'Mô hình 3D góc setup, kéo để xoay');
    stage.prepend(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.1, 1.24, -1.55);
    controls.update();
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 3.8;
    controls.maxDistance = 8.5;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.maxAzimuthAngle = Math.PI * 0.88;
    controls.minAzimuthAngle = -Math.PI * 0.88;

    function renderScene() {
      renderer.render(scene, camera);
    }
    controls.addEventListener('change', renderScene);

    const components = [
      { id: 'desk', label: 'Bàn gỗ sồi', detail: '245 × 100 CM', icon: '▱', create: createDesk },
      { id: 'display', label: 'Màn hình & phím', detail: '27″ / MECH', icon: '▣', create: () => { const group = new THREE.Group(); const monitor = createMonitor(); monitor.position.z = 0.18; group.add(monitor, createKeyboard(), createMouse()); return group; } },
      { id: 'chair', label: 'Ghế làm việc', detail: 'LƯỚI / KIM LOẠI', icon: '⌑', create: createChair },
      { id: 'lamp', label: 'Đèn kẹp đen', detail: 'LED / KIM LOẠI', icon: '⌁', create: createLamp },
      { id: 'plant', label: 'Cây đặt sàn', detail: 'GỐM / LÁ', icon: '❧', create: createPlant },
    ];
    const groups = new Map();
    components.forEach((component) => {
      const group = component.create();
      if (component.id === 'plant') group.position.set(1.48, 0, -1.8);
      else if (component.id === 'desk') group.position.z = -1.95;
      else if (component.id === 'chair') group.position.z = -1.8;
      else group.position.z = -2.1;
      if (component.id === 'lamp') {
        const taskLamp = groups.get('desk').userData.taskLamp;
        taskLamp.scale.setScalar(0.78);
        taskLamp.position.set(0.37, 0.18, 0);
        group.add(taskLamp);
        group.userData.bulb = groups.get('desk').userData.taskLampLight;
        group.userData.taskDiffuser = groups.get('desk').userData.taskDiffuser;
      }
      scene.add(group);
      groups.set(component.id, group);
      if (objectList) {
        const button = document.createElement('button');
        button.className = 'object-toggle';
        button.type = 'button';
        button.setAttribute('aria-pressed', 'true');
        button.setAttribute('aria-label', `Ẩn ${component.label}`);
        button.innerHTML = `<span class="object-icon" aria-hidden="true">${component.icon}</span><span>${component.label}</span><span class="object-meta">${component.detail}</span>`;
        button.addEventListener('click', () => {
          group.visible = !group.visible;
          button.setAttribute('aria-pressed', String(group.visible));
          button.setAttribute('aria-label', `${group.visible ? 'Ẩn' : 'Hiện'} ${component.label}`);
          renderScene();
        });
        objectList.append(button);
      }
    });

    const strengthInput = document.querySelector('#light-strength');
    const temperatureInput = document.querySelector('#light-temperature');
    const directionInput = document.querySelector('#light-direction');
    const lampButton = document.querySelector('#lamp-switch');
    const ledButton = document.querySelector('#led-switch');
    const ledStrengthInput = document.querySelector('#led-strength');
    const ledTemperatureInput = document.querySelector('#led-temperature');
    const lampLight = groups.get('lamp')?.userData.bulb;
    const deskGroup = groups.get('desk');
    const wallWashLights = deskGroup?.userData.wallWashLights ?? [];
    const presets = {
      day: { strength: 72, temperature: 5600, direction: 32, lamp: false, label: 'MODE 01' },
      sunset: { strength: 58, temperature: 3900, direction: -25, lamp: false, label: 'MODE 02' },
      night: { strength: 12, temperature: 3200, direction: 12, lamp: true, label: 'MODE 03' },
    };
    const presetButtons = [...document.querySelectorAll('.light-mode')];

    function temperatureColor(kelvin) {
      const temperature = kelvin / 100;
      const red = temperature <= 66 ? 255 : 329.698727446 * ((temperature - 60) ** -0.1332047592);
      const green = temperature <= 66
        ? 99.4708025861 * Math.log(temperature) - 161.1195681661
        : 288.1221695283 * ((temperature - 60) ** -0.0755148492);
      const blue = temperature >= 66 ? 255 : temperature <= 19 ? 0 : 138.5177312231 * Math.log(temperature - 10) - 305.0447927307;
      return new THREE.Color().setRGB(
        THREE.MathUtils.clamp(red, 0, 255) / 255,
        THREE.MathUtils.clamp(green, 0, 255) / 255,
        THREE.MathUtils.clamp(blue, 0, 255) / 255,
        THREE.SRGBColorSpace,
      );
    }

    function applyLighting(activeMode = 'custom') {
      if (!strengthInput) return;
      const strength = Number(strengthInput.value);
      const temperature = Number(temperatureInput.value);
      const direction = Number(directionInput.value);
      const ledStrength = Number(ledStrengthInput?.value || 100);
      const ledTemperature = Number(ledTemperatureInput?.value || 4000);
      const lampOn = lampButton?.getAttribute('aria-pressed') === 'true';
      const ledOn = ledButton?.getAttribute('aria-pressed') === 'true';
      fill.intensity = strength / 72 * 2.05;
      sun.intensity = strength / 72 * 3.1;
      sun.color.copy(temperatureColor(temperature));
      const radians = THREE.MathUtils.degToRad(direction);
      sun.position.set(Math.sin(radians) * 5.3, 6.5, Math.cos(radians) * 5.3);
      if (lampLight) lampLight.intensity = lampOn ? 5.4 : 0;
      const ledColor = temperatureColor(ledTemperature);
      wallWashLights.forEach((light) => {
        light.color.copy(ledColor);
        light.intensity = ledOn ? 0.6 * ledStrength / 100 : 0;
      });
      if (deskGroup?.userData.ledDiffuser) {
        deskGroup.userData.ledDiffuser.material.color.copy(ledColor);
        deskGroup.userData.ledDiffuser.material.emissive.copy(ledColor);
        deskGroup.userData.ledDiffuser.material.emissiveIntensity = ledOn ? 1.5 * ledStrength / 100 : 0;
      }
      const taskDiffuser = groups.get('lamp')?.userData.taskDiffuser;
      if (taskDiffuser) taskDiffuser.material.emissiveIntensity = lampOn ? 1.5 : 0;
      const strVal = document.querySelector('#strength-value');
      if (strVal) strVal.textContent = `${strength}%`;
      const tempVal = document.querySelector('#temperature-value');
      if (tempVal) tempVal.textContent = `${temperature.toLocaleString('vi-VN')} K`;
      const dirVal = document.querySelector('#direction-value');
      if (dirVal) dirVal.textContent = `${direction > 0 ? '+' : ''}${direction}°`;
      lampButton?.setAttribute('aria-pressed', String(lampOn));
      presetButtons.forEach((button) => {
        const selected = button.dataset.mode === activeMode;
        button.classList.toggle('is-active', selected);
        if (button.dataset.mode === 'custom') button.setAttribute('aria-pressed', String(selected));
      });
      const labels = { day: 'MODE 01', sunset: 'MODE 02', night: 'MODE 03', custom: 'TÙY CHỈNH' };
      const ledStrVal = document.querySelector('#led-strength-value');
      if (ledStrVal) ledStrVal.textContent = `${ledStrength}%`;
      const ledTempVal = document.querySelector('#led-temperature-value');
      if (ledTempVal) ledTempVal.textContent = `${ledTemperature.toLocaleString('vi-VN')} K`;
      const modeLabel = document.querySelector('#lighting-mode-label');
      if (modeLabel) modeLabel.textContent = labels[activeMode] ?? labels.custom;
      renderScene();
    }

    presetButtons.forEach((button) => button.addEventListener('click', () => {
      const mode = button.dataset.mode;
      const preset = presets[mode];
      if (preset && strengthInput) {
        strengthInput.value = String(preset.strength);
        temperatureInput.value = String(preset.temperature);
        directionInput.value = String(preset.direction);
        lampButton?.setAttribute('aria-pressed', String(preset.lamp));
        applyLighting(mode);
      } else {
        applyLighting('custom');
      }
    }));

    [strengthInput, temperatureInput, directionInput, ledStrengthInput, ledTemperatureInput]
      .filter(Boolean)
      .forEach((input) => input.addEventListener('input', () => applyLighting('custom')));

    lampButton?.addEventListener('click', () => {
      lampButton.setAttribute('aria-pressed', String(lampButton.getAttribute('aria-pressed') !== 'true'));
      applyLighting('custom');
    });

    ledButton?.addEventListener('click', () => {
      ledButton.setAttribute('aria-pressed', String(ledButton.getAttribute('aria-pressed') !== 'true'));
      applyLighting('custom');
    });

    applyLighting('day');

    const views = {
      corner: { position: new THREE.Vector3(3.75, 3.35, 3.65), target: new THREE.Vector3(0.1, 1.24, -1.55) },
      front: { position: new THREE.Vector3(0.1, 2.75, 4.35), target: new THREE.Vector3(0.12, 1.2, -1.65) },
      side: { position: new THREE.Vector3(5.6, 3.0, -1.45), target: new THREE.Vector3(0.14, 1.2, -1.6) },
    };

    function setView(name) {
      const view = views[name];
      if (!view) return;
      document.querySelectorAll('.view-button').forEach((button) => button.classList.toggle('is-active', button.dataset.view === name));
      if (transition) cancelAnimationFrame(transition);
      const fromPosition = camera.position.clone();
      const fromTarget = controls.target.clone();
      const duration = reducedMotion.matches ? 0 : 460;
      const started = performance.now();
      const animate = (now) => {
        const raw = duration ? Math.min(1, (now - started) / duration) : 1;
        const t = raw * raw * (3 - 2 * raw);
        camera.position.lerpVectors(fromPosition, view.position, t);
        controls.target.lerpVectors(fromTarget, view.target, t);
        controls.update();
        renderScene();
        if (raw < 1) transition = requestAnimationFrame(animate);
        else transition = 0;
      };
      transition = requestAnimationFrame(animate);
    }

    viewButtons.forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
    document.querySelector('#reset-view')?.addEventListener('click', () => setView('corner'));
    if (mobileControls) {
      for (const button of viewButtons) {
        if (button.parentElement !== mobileControls) mobileControls.append(button.cloneNode(true));
      }
      mobileControls.querySelectorAll('.view-button').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
    }

    function resize() {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderScene();
    }
    observer = new ResizeObserver(resize);
    observer.observe(stage);

    resize();
    renderScene();

    if (status) {
      status.classList.add('is-hidden');
      window.setTimeout(() => status?.remove(), 500);
    }

    const itemCount = document.querySelector('#item-count');
    if (itemCount) itemCount.textContent = `${components.length.toString().padStart(2, '0')} MÓN`;

    // Render loop for OrbitControls damping
    let isRunning = true;
    function animateLoop() {
      if (!isRunning) return;
      if (controls && controls.enableDamping) {
        controls.update();
        renderer.render(scene, camera);
      }
      animationId = requestAnimationFrame(animateLoop);
    }
    animateLoop();

    return function cleanupStudio() {
      isRunning = false;
      if (animationId) cancelAnimationFrame(animationId);
      if (transition) cancelAnimationFrame(transition);
      observer?.disconnect();
      mutationObserver?.disconnect();
      controls?.dispose();
      renderer?.dispose();
      renderer?.domElement?.remove();
    };
  } catch (error) {
    console.error('Không thể dựng scene 3D', error);
    if (status) {
      status.classList.add('is-error');
      status.innerHTML = '<span>Trình duyệt chưa bật được WebGL cho cảnh 3D.</span>';
      status.classList.remove('is-hidden');
    }
    return () => {};
  }
}
