import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const materials = {
  oak: new THREE.MeshStandardMaterial({ color: 0xb98960, roughness: 0.76 }),
  oakLight: new THREE.MeshStandardMaterial({ color: 0xc99b70, roughness: 0.78 }),
  oakEdge: new THREE.MeshStandardMaterial({ color: 0x8b6143, roughness: 0.8 }),
  black: new THREE.MeshStandardMaterial({ color: 0x292d2c, roughness: 0.42, metalness: 0.18 }),
  graphite: new THREE.MeshStandardMaterial({ color: 0x444845, roughness: 0.62, metalness: 0.12 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x85877f, roughness: 0.3, metalness: 0.76 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xe8dfcd, roughness: 0.34 }),
  green: new THREE.MeshStandardMaterial({ color: 0x24743a, roughness: 0.76, side: THREE.DoubleSide }),
  greenLight: new THREE.MeshStandardMaterial({ color: 0x51a84e, roughness: 0.74, side: THREE.DoubleSide }),
  greenDark: new THREE.MeshStandardMaterial({ color: 0x164d2d, roughness: 0.8 }),
  greenPot: new THREE.MeshStandardMaterial({ color: 0x43764c, roughness: 0.34, metalness: 0.035 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x4d4034, roughness: 0.95 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x222c30, roughness: 0.18, metalness: 0.12, emissive: 0x172023, emissiveIntensity: 0.22 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x252927, roughness: 0.94 }),
  fabricSeam: new THREE.MeshStandardMaterial({ color: 0x111513, roughness: 0.96 }),
  deskMat: new THREE.MeshStandardMaterial({ color: 0x62685d, roughness: 0.97 }),
  ledBody: new THREE.MeshStandardMaterial({ color: 0x171a18, roughness: 0.38, metalness: 0.52 }),
  ledGlow: new THREE.MeshStandardMaterial({ color: 0xffe5bb, emissive: 0xffd69a, emissiveIntensity: 1.5, roughness: 0.38 }),
};

function box(group, name, position, size, material, bevel = 0) {
  const geometry = bevel
    ? new RoundedBoxGeometry(...size, 3, bevel)
    : new THREE.BoxGeometry(...size);
  const item = new THREE.Mesh(geometry, material);
  item.name = name;
  item.position.set(...position);
  item.castShadow = true;
  item.receiveShadow = true;
  group.add(item);
  return item;
}

function cylinder(group, name, position, radiusTop, radiusBottom, height, material, radialSegments = 24) {
  const item = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), material);
  item.name = name;
  item.position.set(...position);
  item.castShadow = true;
  item.receiveShadow = true;
  group.add(item);
  return item;
}

function rod(group, name, start, end, radius, material, radialSegments = 12) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const delta = new THREE.Vector3().subVectors(b, a);
  const item = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), radialSegments), material);
  item.name = name;
  item.position.copy(a).add(b).multiplyScalar(0.5);
  item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  item.castShadow = true;
  group.add(item);
  return item;
}

function beam(group, name, start, end, width, depth, material) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const delta = new THREE.Vector3().subVectors(b, a);
  const item = new THREE.Mesh(new THREE.BoxGeometry(width, delta.length(), depth), material);
  item.name = name;
  item.position.copy(a).add(b).multiplyScalar(0.5);
  item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  item.castShadow = true;
  item.receiveShadow = true;
  group.add(item);
  return item;
}

function leafBlade(group, start, end, width, material, name, roll = 0) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const axis = new THREE.Vector3().subVectors(to, from);
  const length = axis.length();
  const lengthSteps = 12;
  const widthSteps = 4;
  const vertices = [];
  const indices = [];
  for (let row = 0; row <= lengthSteps; row += 1) {
    const t = row / lengthSteps;
    const taper = Math.pow(Math.sin(Math.PI * t), 0.72);
    for (let column = 0; column <= widthSteps; column += 1) {
      const u = column / widthSteps * 2 - 1;
      vertices.push(u * width * 0.5 * taper, (t - 0.5) * length, 0.035 * Math.sin(Math.PI * t) * (1 - u * u));
    }
  }
  for (let row = 0; row < lengthSteps; row += 1) {
    for (let column = 0; column < widthSteps; column += 1) {
      const a = row * (widthSteps + 1) + column;
      const b = a + widthSteps + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  mesh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  rod(group, `${name} gân lá`, start, end, 0.0025, materials.greenDark, 6);
  return mesh;
}

export function createDesk() {
  const group = new THREE.Group();
  group.name = 'Bàn gỗ sồi';
  box(group, 'Mặt bàn gỗ sồi', [0, 0.76, 0], [2.45, 0.085, 1.0], materials.oakLight, 0.025);
  box(group, 'Lớp cạnh mặt bàn', [0, 0.704, 0], [2.39, 0.018, 0.95], materials.oakEdge, 0.008);
  for (const x of [-1.08, 1.08]) {
    for (const z of [-0.38, 0.38]) {
      box(group, 'Trụ chân bàn', [x, 0.36, z], [0.055, 0.67, 0.055], materials.graphite, 0.012);
    }
    box(group, 'Thanh chân bàn', [x, 0.045, 0], [0.105, 0.045, 0.9], materials.black, 0.018);
    for (const z of [-0.38, 0.38]) {
      cylinder(group, 'Nút cân chân', [x, 0.018, z], 0.034, 0.034, 0.016, materials.black, 16);
    }
  }
  box(group, 'Thanh giằng sau', [0, 0.67, -0.38], [2.1, 0.035, 0.045], materials.graphite, 0.01);
  box(group, 'Thanh giằng trước', [0, 0.67, 0.38], [2.1, 0.035, 0.045], materials.graphite, 0.01);
  box(group, 'Yếm bàn', [0, 0.61, 0.405], [1.95, 0.11, 0.055], materials.oak);
  box(group, 'Ngăn kéo', [0, 0.54, 0.435], [0.64, 0.12, 0.04], materials.oakLight, 0.018);
  box(group, 'Tay nắm ngăn kéo', [0, 0.535, 0.461], [0.12, 0.018, 0.014], materials.metal, 0.004);
  cylinder(group, 'Vòng luồn dây', [0.91, 0.806, -0.365], 0.031, 0.031, 0.006, materials.graphite, 24);
  box(group, 'Máng đi dây', [0, 0.655, -0.37], [0.72, 0.045, 0.17], materials.black, 0.018);
  const strip = box(group, 'Vỏ LED hắt tường', [0, 0.711, -0.487], [2.24, 0.018, 0.022], materials.ledBody, 0.006);
  const diffuser = box(group, 'Dải LED', [0, 0.709, -0.501], [2.16, 0.009, 0.006], materials.ledGlow.clone(), 0.003);
  const wallWash = [];
  for (const x of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) {
    const light = new THREE.SpotLight(0xffd9ad, 0.6, 1.0, Math.PI / 3.2, 1, 2);
    light.name = 'LED chiếu tường';
    light.position.set(x, 0.7, -0.5);
    const target = new THREE.Object3D();
    target.name = 'Điểm hắt tường';
    target.position.set(x, 0.8, -0.72);
    group.add(target);
    light.target = target;
    group.add(light);
    wallWash.push(light);
  }
  group.userData.wallWashLights = wallWash;
  group.userData.ledDiffuser = diffuser;
  group.userData.ledBody = strip;
  const clampLamp = new THREE.Group();
  clampLamp.name = 'Đèn kẹp khớp nối đen';
  box(clampLamp, 'Ngàm kẹp trên', [1.0, 0.82, -0.035], [0.22, 0.045, 0.15], materials.ledBody, 0.018);
  box(clampLamp, 'Ngàm kẹp dưới', [1.0, 0.675, -0.035], [0.13, 0.035, 0.12], materials.ledBody, 0.012);
  box(clampLamp, 'Ốp cạnh ngàm', [1.0, 0.735, 0.04], [0.16, 0.12, 0.035], materials.black, 0.014);
  rod(clampLamp, 'Vít kẹp', [1.0, 0.67, -0.02], [1.0, 0.74, -0.02], 0.016, materials.metal);
  rod(clampLamp, 'Tay vặn ngàm', [0.94, 0.665, -0.02], [1.06, 0.665, -0.02], 0.012, materials.black);
  const base = [0.98, 0.87, -0.03];
  const elbow = [0.86, 1.62, -0.03];
  const upper = [0.18, 2.16, -0.03];
  beam(clampLamp, 'Tay đèn dưới', base, elbow, 0.048, 0.036, materials.ledBody);
  beam(clampLamp, 'Tay đèn trên', elbow, upper, 0.048, 0.036, materials.ledBody);
  for (const [point, radius] of [[base, 0.068], [elbow, 0.071], [upper, 0.06]]) {
    cylinder(clampLamp, 'Khớp xoay đèn', point, radius, radius, 0.035, materials.black, 28).rotation.x = Math.PI / 2;
    cylinder(clampLamp, 'Nắp khớp kim loại', [point[0], point[1], point[2] + 0.022], radius * 0.38, radius * 0.38, 0.009, materials.metal, 20).rotation.x = Math.PI / 2;
  }
  box(clampLamp, 'Thanh đèn LED đen', [-0.27, 2.16, -0.03], [0.9, 0.055, 0.07], materials.ledBody, 0.024);
  const taskDiffuser = box(clampLamp, 'Mặt tán sáng đèn', [-0.27, 2.125, -0.03], [0.82, 0.012, 0.045], materials.ledGlow, 0.006);
  const taskLight = new THREE.SpotLight(0xffe7c2, 1.8, 2.2, Math.PI / 5, 0.68, 2);
  taskLight.name = 'Ánh sáng đèn kẹp';
  taskLight.position.set(-0.27, 2.08, -0.02);
  const taskTarget = new THREE.Object3D();
  taskTarget.name = 'Điểm rọi xuống mặt bàn';
  taskTarget.position.set(-0.27, 0.8, 0.12);
  clampLamp.add(taskTarget);
  taskLight.target = taskTarget;
  taskLight.castShadow = true;
  taskLight.shadow.mapSize.set(512, 512);
  taskLight.shadow.bias = -0.00025;
  clampLamp.add(taskLight);
  group.userData.taskLamp = clampLamp;
  group.userData.taskLampLight = taskLight;
  group.userData.taskDiffuser = taskDiffuser;
  return group;
}

export function createMonitor() {
  const group = new THREE.Group();
  group.name = 'Màn hình';
  box(group, 'Vỏ màn hình', [0, 1.305, -0.505], [0.97, 0.58, 0.075], materials.black, 0.035);
  box(group, 'Mặt kính', [0, 1.31, -0.462], [0.91, 0.515, 0.012], materials.screen, 0.004);
  box(group, 'Viền dưới', [0, 1.018, -0.46], [0.97, 0.035, 0.035], materials.graphite);
  cylinder(group, 'Đèn báo màn hình', [0.43, 1.018, -0.438], 0.009, 0.009, 0.005, materials.green, 10).rotation.x = Math.PI / 2;
  rod(group, 'Trụ đỡ màn hình', [0, 1.007, -0.505], [0, 0.83, -0.505], 0.026, materials.metal);
  box(group, 'Chân đế màn hình', [0, 0.805, -0.44], [0.35, 0.028, 0.23], materials.graphite);
  return group;
}

export function createKeyboard() {
  const group = new THREE.Group();
  group.name = 'Bàn phím';
  box(group, 'Tấm lót bàn', [0.05, 0.805, 0.12], [1.17, 0.012, 0.42], materials.deskMat, 0.006);
  box(group, 'Thân bàn phím', [0, 0.817, 0.1], [0.68, 0.045, 0.235], materials.graphite);
  const keyMat = new THREE.MeshStandardMaterial({ color: 0xd2cec2, roughness: 0.72 });
  for (let row = 0; row < 4; row += 1) {
    const count = row === 3 ? 5 : 13;
    for (let i = 0; i < count; i += 1) {
      const x = count === 5 ? (i - 2) * 0.09 : (i - 6) * 0.047;
      const z = 0.027 + row * 0.049;
      box(group, `Phím ${row}-${i}`, [x, 0.847, z], [count === 5 ? 0.064 : 0.034, 0.012, 0.031], keyMat);
    }
  }
  return group;
}

export function createChair() {
  const group = new THREE.Group();
  group.name = 'Ghế làm việc';
  box(group, 'Đệm ghế đúc công thái học', [0, 0.52, 0.73], [0.62, 0.14, 0.58], materials.fabric, 0.065);
  box(group, 'Khung tựa lưng', [0, 0.91, 0.98], [0.62, 0.68, 0.15], materials.graphite, 0.075);
  box(group, 'Tựa đầu ghế', [0, 1.28, 0.97], [0.42, 0.13, 0.17], materials.fabric, 0.06);
  box(group, 'Gối tựa đầu', [0, 1.28, 0.875], [0.3, 0.065, 0.025], materials.fabricSeam, 0.014);
  box(group, 'Đệm thắt lưng', [0, 0.84, 0.895], [0.43, 0.13, 0.025], materials.fabricSeam, 0.012);
  box(group, 'Thanh đỡ thắt lưng', [0, 0.84, 1.085], [0.48, 0.04, 0.025], materials.metal, 0.012);
  for (const x of [-0.23, 0.23]) {
    rod(group, 'Khung lưng ghế', [x, 0.65, 1.075], [x, 1.22, 1.075], 0.014, materials.black);
    rod(group, 'Gân lưng lưới', [x, 0.69, 0.97], [x, 1.2, 0.97], 0.01, materials.graphite);
  }
  for (const x of [-0.16, -0.08, 0, 0.08, 0.16]) {
    rod(group, 'Sợi lưới lưng', [x, 0.7, 1.085], [x, 1.16, 1.085], 0.0035, materials.fabricSeam, 6);
  }
  for (const y of [0.72, 0.78, 0.9, 0.96, 1.02, 1.08, 1.14]) {
    rod(group, 'Sợi lưới ngang', [-0.21, y, 1.087], [0.21, y, 1.087], 0.0035, materials.fabricSeam, 6);
  }
  for (const z of [0.54, 0.67, 0.8, 0.91]) {
    box(group, 'Đường may đệm', [0, 0.594, z], [0.42, 0.004, 0.004], materials.fabricSeam);
  }
  rod(group, 'Trụ ghế', [0, 0.05, 0.73], [0, 0.44, 0.73], 0.035, materials.metal);
  cylinder(group, 'Chụp chân ghế', [0, 0.12, 0.73], 0.07, 0.085, 0.12, materials.black);
  for (let i = 0; i < 5; i += 1) {
    const angle = i * Math.PI * 2 / 5;
    const end = [Math.cos(angle) * 0.39, 0.055, 0.73 + Math.sin(angle) * 0.39];
    rod(group, 'Chân sao', [0, 0.11, 0.73], end, 0.022, materials.graphite);
    cylinder(group, 'Bánh xe', [end[0], 0.035, end[2]], 0.048, 0.048, 0.045, materials.black, 16).rotation.z = Math.PI / 2;
  }
  rod(group, 'Tay ghế trái', [-0.33, 0.56, 0.75], [-0.33, 0.7, 0.75], 0.022, materials.graphite);
  rod(group, 'Tay ghế phải', [0.33, 0.56, 0.75], [0.33, 0.7, 0.75], 0.022, materials.graphite);
  box(group, 'Đệm tay trái', [-0.33, 0.71, 0.75], [0.1, 0.035, 0.27], materials.black);
  box(group, 'Đệm tay phải', [0.33, 0.71, 0.75], [0.1, 0.035, 0.27], materials.black);
  cylinder(group, 'Núm chỉnh độ cao', [0.075, 0.31, 0.78], 0.047, 0.047, 0.04, materials.graphite, 20).rotation.z = Math.PI / 2;
  return group;
}

export function createLamp() {
  const group = new THREE.Group();
  group.name = 'Đèn kẹp công thái học';
  return group;
}

export function createPlant() {
  const group = new THREE.Group();
  group.name = 'Cây xanh';
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.125, 0.28, 40), materials.greenPot);
  pot.name = 'Chậu gốm'; pot.position.set(0, 0.17, 0); pot.castShadow = true; group.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.163, 0.018, 8, 40), materials.greenPot);
  rim.name = 'Miệng chậu'; rim.rotation.x = Math.PI / 2; rim.position.set(0, 0.31, 0); rim.castShadow = true; group.add(rim);
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.025, 40), materials.greenDark);
  saucer.name = 'Đĩa lót chậu'; saucer.position.set(0, 0.018, 0); saucer.castShadow = true; group.add(saucer);
  const potRib = new THREE.MeshStandardMaterial({ color: 0x65966a, roughness: 0.38, metalness: 0.02 });
  for (let i = 0; i < 18; i += 1) {
    const angle = i * Math.PI * 2 / 18;
    rod(group, 'Gân nổi chậu', [Math.sin(angle) * 0.132, 0.055, Math.cos(angle) * 0.132], [Math.sin(angle) * 0.166, 0.285, Math.cos(angle) * 0.166], 0.0035, potRib, 6);
  }
  cylinder(group, 'Đất trong chậu', [0, 0.315, 0], 0.15, 0.15, 0.018, materials.soil, 24);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x326d35, roughness: 0.82 });
  const stems = [
    [[0, 0.32, 0], [-0.08, 0.93, -0.02]], [[0, 0.32, 0], [0.15, 0.83, 0.04]],
    [[0, 0.32, 0], [-0.21, 0.74, 0.05]], [[0, 0.32, 0], [0.06, 1.08, -0.02]],
    [[0, 0.32, 0], [0.29, 0.66, -0.04]], [[0, 0.32, 0], [-0.1, 0.63, -0.12]],
    [[0, 0.32, 0], [-0.28, 0.62, 0.02]], [[0, 0.32, 0], [0.24, 0.98, -0.1]],
    [[0, 0.32, 0], [0.02, 0.86, 0.15]],
  ];
  stems.forEach(([a, b], i) => {
    rod(group, `Cành ${i}`, a, b, 0.012, stemMat, 8);
    const mid = new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), 0.65);
    const sign = i % 2 ? 1 : -1;
    const tip = new THREE.Vector3(...b).add(new THREE.Vector3(sign * 0.12, 0.08, (i % 3 - 1) * 0.07));
    leafBlade(group, mid.toArray(), tip.toArray(), 0.17, i % 2 ? materials.green : materials.greenLight, `Lá lớn ${i}`, i * 0.36);
    const lower = new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), 0.38);
    const lowerTip = lower.clone().add(new THREE.Vector3(sign * 0.2, 0.08, (i % 3 - 1) * 0.13));
    leafBlade(group, lower.toArray(), lowerTip.toArray(), 0.13, i % 2 ? materials.greenLight : materials.green, `Lá bên ${i}`, -i * 0.25);
  });
  return group;
}

export function createMouse() {
  const group = new THREE.Group();
  group.name = 'Chuột không dây';
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  const shell = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xdedbd1, roughness: 0.48 }));
  shell.name = 'Vỏ chuột'; shell.position.set(0.56, 0.85, 0.12); shell.scale.set(0.075, 0.035, 0.12); shell.castShadow = true; group.add(shell);
  box(group, 'Đường chia chuột', [0.56, 0.88, 0.12], [0.003, 0.003, 0.095], materials.metal);
  return group;
}
