import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "meshoptimizer";
import { SKETCHFAB_ASSETS } from "../../shared/constants";

export type ModelStatus = "idle" | "loading" | "ready" | "missing" | "error";

export interface ModelAssetState {
  status: ModelStatus;
  progress: number;
  vertexCount: number;
  triangleCount: number;
  error?: string;
}

export interface LoadedFireInTheSky {
  group: THREE.Group;
  vertexCount: number;
  triangleCount: number;
}

export interface LoadedChainSpear {
  root: THREE.Group;
  spearPivot: THREE.Group;
  chainNodes: THREE.Object3D[];
  tipMaterialTargets: THREE.MeshStandardMaterial[];
  vertexCount: number;
  triangleCount: number;
}

let sharedLoader: GLTFLoader | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

function getGltfLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;

  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/");
  draco.preload();
  sharedDracoLoader = draco;

  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  sharedLoader = loader;
  return loader;
}

export function disposeSharedModelLoaders(): void {
  if (sharedDracoLoader) {
    sharedDracoLoader.dispose();
    sharedDracoLoader = null;
  }
  sharedLoader = null;
}

async function verifyBinaryGlbAvailable(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-15" },
      cache: "force-cache",
    });
    if (!response.ok) return false;
    const contentType = (response.headers.get("Content-Type") ?? "").toLowerCase();
    // Cloudflare SPA fallback returns text/html for missing asset paths
    if (contentType.includes("text/html")) return false;
    const buf = await response.arrayBuffer();
    if (buf.byteLength < 4) return false;
    const magic = new DataView(buf).getUint32(0, true);
    // Standard GLB magic header "glTF" (0x46546C67) or text glTF JSON starting with '{'
    const firstByte = new Uint8Array(buf)[0];
    return magic === 0x46546c67 || firstByte === 0x7b;
  } catch {
    return false;
  }
}

function measureAndOptimizeScene(
  root: THREE.Object3D,
  options: { isBackground: boolean; maxAnisotropy: number },
): { vertexCount: number; triangleCount: number } {
  let vertexCount = 0;
  let triangleCount = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry;
      if (geo instanceof THREE.BufferGeometry) {
        const pos = geo.getAttribute("position");
        if (pos) vertexCount += pos.count;
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (pos) {
          triangleCount += Math.floor(pos.count / 3);
        }
      }

      obj.frustumCulled = true;
      if (options.isBackground) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const stdMat = mat as THREE.MeshStandardMaterial;
        if (stdMat.map) {
          stdMat.map.anisotropy = Math.min(options.maxAnisotropy, 4);
        }
        if (options.isBackground && stdMat.transparent && stdMat.alphaTest === 0) {
          // Avoid costly sorting artifacts & excessive overdraw on heavy foliage/sky strokes
          stdMat.depthWrite = false;
        }
      }
    }
  });

  return { vertexCount, triangleCount };
}

export async function loadFireInTheSkyModel(
  onProgress: (progress: number) => void,
  maxAnisotropy = 4,
): Promise<{ status: "ready"; asset: LoadedFireInTheSky } | { status: "missing" } | { status: "error"; error: string }> {
  const url = SKETCHFAB_ASSETS.fireInTheSky.modelPath;
  const available = await verifyBinaryGlbAvailable(url);
  if (!available) {
    return { status: "missing" };
  }

  try {
    const loader = getGltfLoader();
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.load(
        url,
        resolve,
        (evt) => {
          if (evt.total > 0) {
            onProgress(Math.min(1, evt.loaded / evt.total));
          }
        },
        reject,
      );
    });

    const group = new THREE.Group();
    group.name = "FireInTheSkyEnvironment";
    const model = gltf.scene;

    // Normalize bounds so framing stays predictable regardless of source export units
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetScale = 14 / maxDim;

    model.position.sub(center);
    model.scale.setScalar(targetScale);
    group.add(model);

    const metrics = measureAndOptimizeScene(group, {
      isBackground: true,
      maxAnisotropy,
    });

    return {
      status: "ready",
      asset: {
        group,
        ...metrics,
      },
    };
  } catch (err) {
    return {
      status: "error",
      error: err instanceof Error ? err.message : "Failed to load Fire in the Sky model",
    };
  }
}

export async function loadChainSpearModel(
  onProgress: (progress: number) => void,
  maxAnisotropy = 4,
): Promise<{ status: "ready"; asset: LoadedChainSpear } | { status: "missing" } | { status: "error"; error: string }> {
  const url = SKETCHFAB_ASSETS.chainSpear.modelPath;
  const available = await verifyBinaryGlbAvailable(url);
  if (!available) {
    return { status: "missing" };
  }

  try {
    const loader = getGltfLoader();
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.load(
        url,
        resolve,
        (evt) => {
          if (evt.total > 0) {
            onProgress(Math.min(1, evt.loaded / evt.total));
          }
        },
        reject,
      );
    });

    const root = new THREE.Group();
    root.name = "ChainSpearCursorRoot";
    const spearPivot = new THREE.Group();
    spearPivot.name = "ChainSpearPivot";
    const model = gltf.scene;

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 1.65 / maxDim;

    model.scale.setScalar(scale);
    // Align the forward-most tip along the longest axis to (0, 0, 0) so the tip hits the exact cursor hotspot
    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledSize = scaledBox.getSize(new THREE.Vector3());
    if (scaledSize.y >= scaledSize.x && scaledSize.y >= scaledSize.z) {
      model.position.set(-center.x * scale, -scaledBox.max.y, -center.z * scale);
      // Tilt slightly toward screen-pointer angle (-38 deg) with tip at origin
      spearPivot.rotation.z = THREE.MathUtils.degToRad(36);
    } else if (scaledSize.x >= scaledSize.z) {
      model.position.set(-scaledBox.max.x, -center.y * scale, -center.z * scale);
      spearPivot.rotation.z = THREE.MathUtils.degToRad(132);
    } else {
      model.position.set(-center.x * scale, -center.y * scale, -scaledBox.max.z);
      spearPivot.rotation.x = THREE.MathUtils.degToRad(62);
    }

    spearPivot.add(model);
    root.add(spearPivot);

    const chainNodes: THREE.Object3D[] = [];
    const tipMaterialTargets: THREE.MeshStandardMaterial[] = [];

    model.traverse((obj) => {
      const lower = obj.name.toLowerCase();
      if (lower.includes("chain") || lower.includes("link") || lower.includes("rope") || lower.includes("tail")) {
        chainNodes.push(obj);
      }
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial) {
            tipMaterialTargets.push(mat);
          }
        }
      }
    });

    const metrics = measureAndOptimizeScene(root, {
      isBackground: false,
      maxAnisotropy,
    });

    return {
      status: "ready",
      asset: {
        root,
        spearPivot,
        chainNodes,
        tipMaterialTargets,
        ...metrics,
      },
    };
  } catch (err) {
    return {
      status: "error",
      error: err instanceof Error ? err.message : "Failed to load Chain Spear model",
    };
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const anyMat = mat as unknown as Record<string, unknown>;
        for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "alphaMap"]) {
          const tex = anyMat[key];
          if (tex instanceof THREE.Texture) {
            tex.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}
