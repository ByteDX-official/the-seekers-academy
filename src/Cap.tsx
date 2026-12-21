import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useReducedMotion } from 'motion/react'

export default function Cap() {
  const reduced=useReducedMotion()
  return <Canvas dpr={[1,1.35]} frameloop="demand" camera={{position:[4,3.1,5.2],fov:42}} fallback={null}>
    <ambientLight intensity={1.8}/><directionalLight position={[4,5,2]} intensity={3} color="#ffe099"/>
    <group rotation={[0,-0.35,0]}>
      <mesh position={[0,-0.48,0]} rotation={[0,-0.12,0]}><boxGeometry args={[2.9,0.3,1.8]}/><meshStandardMaterial color="#25486e" roughness={0.75}/></mesh>
      <mesh position={[0,-0.45,0.05]} rotation={[0,-0.12,0]}><boxGeometry args={[2.75,0.2,1.72]}/><meshStandardMaterial color="#fff1cc"/></mesh>
      <mesh position={[0,-0.155,0]} rotation={[0,0.19,0]}><boxGeometry args={[2.56,0.31,1.65]}/><meshStandardMaterial color="#d99713" roughness={0.65}/></mesh>
      <mesh position={[0,-0.13,0.06]} rotation={[0,0.19,0]}><boxGeometry args={[2.42,0.2,1.6]}/><meshStandardMaterial color="#fce8ac"/></mesh>
      <group position={[0,0.49,0]} rotation={[0.07,0.2,-0.08]}>
        <mesh position={[0,0.01,0]}><cylinderGeometry args={[0.69,0.83,0.42,36]}/><meshStandardMaterial color="#172b48"/></mesh>
        <mesh position={[0,0.31,0]} rotation={[0,Math.PI/4,0]}><boxGeometry args={[1.72,0.1,1.72]}/><meshStandardMaterial color="#355576" roughness={0.5}/></mesh>
        <mesh position={[0,0.39,0]}><sphereGeometry args={[0.07,15,10]}/><meshStandardMaterial color="#ffce20"/></mesh>
        <mesh position={[0.5,0.39,0.48]} rotation={[0,-Math.PI/4,-Math.PI/2]}><cylinderGeometry args={[0.018,0.018,1.34,10]}/><meshStandardMaterial color="#ffce20"/></mesh>
        <mesh position={[0.99,0.12,0.96]}><cylinderGeometry args={[0.026,0.058,0.55,11]}/><meshStandardMaterial color="#ffce20"/></mesh>
      </group>
    </group>
    {!reduced&&<OrbitControls enableZoom={false} enablePan={false} enableRotate rotateSpeed={0.5} minPolarAngle={0.5} maxPolarAngle={1.5}/>}
  </Canvas>
}
