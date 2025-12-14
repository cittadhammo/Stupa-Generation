import React, { useMemo, useLayoutEffect, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { FractalConfig, ShapeType } from '../types';

interface FractalMeshProps {
  config: FractalConfig;
  opacity?: number;
  onStatsUpdate?: (count: number, limit: number) => void;
  maxInstances?: number;
}

// Cache geometries globally or memoize them strongly
const geometries: Record<string, THREE.BufferGeometry> = {};

const getGeometry = (shape: ShapeType): THREE.BufferGeometry => {
  if (geometries[shape]) return geometries[shape];

  let geo: THREE.BufferGeometry;
  switch (shape) {
    case 'sphere': geo = new THREE.SphereGeometry(0.5, 16, 16); break;
    case 'cylinder': geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 16); break;
    case 'cone': geo = new THREE.ConeGeometry(0.5, 1, 16); break;
    case 'dome': 
      geo = new THREE.SphereGeometry(0.5, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2);
      geo.translate(0, -0.5, 0); 
      break;
    case 'prism': geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 6); break;
    case 'torus': geo = new THREE.TorusGeometry(0.35, 0.15, 8, 24); break;
    case 'pyramid': geo = new THREE.ConeGeometry(0.707, 1, 4); break; // Square base
    case 'tetrahedron': geo = new THREE.TetrahedronGeometry(0.5); break;
    case 'octahedron': geo = new THREE.OctahedronGeometry(0.5); break;
    case 'box':
    default: geo = new THREE.BoxGeometry(1, 1, 1); break;
  }
  geometries[shape] = geo;
  return geo;
};

const FractalMesh: React.FC<FractalMeshProps> = ({ config, opacity = 1, onStatsUpdate, maxInstances = 500000 }) => {
  // Material definition
  const material = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: config.color,
      roughness: 0.8,
      metalness: 0.2,
      transparent: opacity < 1,
      opacity: opacity,
    });
  }, [config.color, opacity]);

  // Compute matrices grouped by shape
  const matricesByShape = useMemo(() => {
    // Determine shapes used
    const shapes = new Set<ShapeType>();
    // Default child shape
    const defaultShape = config.childShape || 'box';
    
    // Collect all used shapes in rules
    config.rules.forEach(r => shapes.add(r.shape || defaultShape));

    // Initialize result map
    const result: Record<string, THREE.Matrix4[]> = {};
    shapes.forEach(s => result[s] = []);
    // Also ensure default is there
    if (!result[defaultShape]) result[defaultShape] = [];

    // Iteration State
    let currentLevelMatrices: THREE.Matrix4[] = [new THREE.Matrix4()]; // Level 0 (Identity)
    
    let totalInstances = 0;

    for (let i = 0; i < config.iterations; i++) {
      const nextLevelMatrices: THREE.Matrix4[] = [];
      const ruleCount = config.rules.length;
      
      // Optimization: Predict if the next full level will exceed the limit.
      // If it does, we stop generating completely to preserve symmetry.
      // A partial level looks like a glitch (missing blocks on one side).
      const predictedNewInstances = currentLevelMatrices.length * ruleCount;
      if (totalInstances + predictedNewInstances > maxInstances) {
        console.warn(`Fractal generation stopped at level ${i} to preserve symmetry. Limit of ${maxInstances} reached.`);
        break;
      }

      for (const parentMatrix of currentLevelMatrices) {
        for (const rule of config.rules) {
          const childMatrix = parentMatrix.clone();
          
          const translation = new THREE.Matrix4().makeTranslation(
            rule.position[0],
            rule.position[1],
            rule.position[2]
          );
          
          const rotation = new THREE.Matrix4().makeRotationFromEuler(
            new THREE.Euler(rule.rotation[0], rule.rotation[1], rule.rotation[2])
          );

          const scale = new THREE.Matrix4().makeScale(
            rule.scale,
            rule.scale,
            rule.scale
          );

          const localTransform = new THREE.Matrix4()
            .multiply(translation)
            .multiply(rotation)
            .multiply(scale);

          childMatrix.multiply(localTransform);
          
          nextLevelMatrices.push(childMatrix);

          // Categorize for rendering
          const s = rule.shape || defaultShape;
          // Ensure array exists (in case AI added a shape not in our init set)
          if (!result[s]) result[s] = [];
          
          result[s].push(childMatrix);
          totalInstances++;
        }
      }
      currentLevelMatrices = nextLevelMatrices;
    }
    
    return result;
  }, [config, maxInstances]);

  // Notify parent of stats
  useEffect(() => {
    if (onStatsUpdate) {
      const total = Object.values(matricesByShape).reduce((acc, m: any) => acc + m.length, 0);
      onStatsUpdate(total, maxInstances);
    }
  }, [matricesByShape, onStatsUpdate, maxInstances]);

  return (
    <group>
      {/* Base Shape (Level 0) Rendered Distinctly */}
      <mesh 
        geometry={getGeometry(config.baseShape)} 
        material={material} 
        castShadow 
        receiveShadow 
      />

      {/* Children (Levels 1..N) Rendered as InstancedMeshes per Shape */}
      {Object.entries(matricesByShape).map(([shape, matrices]) => (
        <ShapeInstances 
          key={shape}
          shape={shape as ShapeType}
          matrices={matrices}
          material={material}
          maxInstances={maxInstances}
        />
      ))}
    </group>
  );
};

// Sub-component to manage specific InstancedMesh
const ShapeInstances: React.FC<{
  shape: ShapeType;
  matrices: THREE.Matrix4[];
  material: THREE.Material;
  maxInstances: number;
}> = ({ shape, matrices, material, maxInstances }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => getGeometry(shape), [shape]);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    const count = Math.min(matrices.length, maxInstances);
    meshRef.current.count = count;
    for (let i = 0; i < count; i++) {
      meshRef.current.setMatrixAt(i, matrices[i]);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [matrices, maxInstances]);

  if (matrices.length === 0) return null;

  return (
    // @ts-ignore
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, maxInstances]}
      material={material}
      castShadow
      receiveShadow
    />
  );
};

export default FractalMesh;