import * as THREE from "three";

export function createStudioSoftboxPMREM(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#07080B");

  // Matte dark studio cyclorama enclosure
  const domeGeo = new THREE.SphereGeometry(24, 32, 24);
  const domeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#08090D"),
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Crisp vertical studio softbox strip — left front key reflection
  const stripLeftGeo = new THREE.PlaneGeometry(1.6, 13);
  const stripLeftMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#FFFFFF").multiplyScalar(2.6),
    side: THREE.DoubleSide,
  });
  const stripLeft = new THREE.Mesh(stripLeftGeo, stripLeftMat);
  stripLeft.position.set(-5.8, 1.4, 4.4);
  stripLeft.lookAt(0, 0.8, 0);
  envScene.add(stripLeft);

  // Crisp vertical rim softbox strip — right rear separation highlight
  const stripRightGeo = new THREE.PlaneGeometry(1.1, 11.5);
  const stripRightMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ECEFF4").multiplyScalar(2.1),
    side: THREE.DoubleSide,
  });
  const stripRight = new THREE.Mesh(stripRightGeo, stripRightMat);
  stripRight.position.set(5.9, 1.6, -3.6);
  stripRight.lookAt(0, 0.8, 0);
  envScene.add(stripRight);

  // Subtle narrow overhead architectural strip for cap chamfer highlights
  const stripTopGeo = new THREE.PlaneGeometry(5.6, 1.3);
  const stripTopMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#F5F3ED").multiplyScalar(1.6),
    side: THREE.DoubleSide,
  });
  const stripTop = new THREE.Mesh(stripTopGeo, stripTopMat);
  stripTop.position.set(0.4, 7.2, 1.8);
  stripTop.lookAt(0, 0, 0);
  envScene.add(stripTop);

  // Subtle secondary front fill card
  const fillCardGeo = new THREE.PlaneGeometry(2.8, 6.0);
  const fillCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#D8D6D0").multiplyScalar(0.55),
    side: THREE.DoubleSide,
  });
  const fillCard = new THREE.Mesh(fillCardGeo, fillCardMat);
  fillCard.position.set(4.5, 0.5, 5.2);
  fillCard.lookAt(0, 0.5, 0);
  envScene.add(fillCard);

  const target = pmrem.fromScene(envScene, 0.02);

  domeGeo.dispose();
  domeMat.dispose();
  stripLeftGeo.dispose();
  stripLeftMat.dispose();
  stripRightGeo.dispose();
  stripRightMat.dispose();
  stripTopGeo.dispose();
  stripTopMat.dispose();
  fillCardGeo.dispose();
  fillCardMat.dispose();
  pmrem.dispose();

  return target;
}
