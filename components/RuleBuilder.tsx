import React, { useMemo, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { TransformRule, ShapeType } from '../types';
import { Edges } from '@react-three/drei';
import { ThemeMode } from '../App';

interface RuleBuilderProps {
  rules: TransformRule[];
  onUpdateRules: (rules: TransformRule[]) => void;
  gridScale: number;
  theme: ThemeMode;
  baseShape: ShapeType;
  brushShape: ShapeType; // The currently selected shape to add
  brushRotation: [number, number, number]; // New prop for rotation
}

const getGeometry = (shape: ShapeType): THREE.BufferGeometry => {
  switch (shape) {
    case 'sphere': return new THREE.SphereGeometry(0.5, 16, 16);
    case 'cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
    case 'cone': return new THREE.ConeGeometry(0.5, 1, 16); 
    case 'dome': {
       const geo = new THREE.SphereGeometry(0.5, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2);
       geo.translate(0, -0.5, 0); 
       return geo;
    }
    case 'prism': return new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
    case 'torus': return new THREE.TorusGeometry(0.35, 0.15, 8, 24);
    case 'pyramid': return new THREE.ConeGeometry(0.707, 1, 4);
    case 'tetrahedron': return new THREE.TetrahedronGeometry(0.5);
    case 'octahedron': return new THREE.OctahedronGeometry(0.5);
    case 'box':
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
};

export const RuleBuilder: React.FC<RuleBuilderProps> = ({ 
  rules, onUpdateRules, gridScale, theme, baseShape, brushShape, brushRotation 
}) => {
  const [hoveredRule, setHoveredRule] = useState<number | null>(null);
  const [ghostPos, setGhostPos] = useState<[number, number, number] | null>(null);

  // Memoize geometries
  const baseGeo = useMemo(() => getGeometry(baseShape), [baseShape]);
  const brushGeo = useMemo(() => getGeometry(brushShape), [brushShape]);

  // Handle pointer move to determine placement preview (Ghost)
  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    
    if (!e.face || !e.object) return;

    const obj = e.object as THREE.Mesh;
    const parent = obj.parent;
    if (!parent) return;

    // 1. Get Point in Object Local Space (handles Object Rotation/Scale)
    // The hit point 'e.point' is in World Space.
    // 'worldToLocal' transforms it into the object's coordinate system.
    const localPoint = obj.worldToLocal(e.point.clone());
    
    // 2. Get Normal in Object Local Space
    // R3F/Three raycaster provides face normals in object space by default.
    const localNormal = e.face.normal.clone();
    
    // 3. Normalize inputs for snapping
    const parentScale = obj.scale.x; 
    
    // localGrid is the size of the brush grid relative to the target object's scale
    const localGrid = gridScale / parentScale;
    
    // Offset center-to-center for stacking
    // Target surface is at 0.5 (for unit box). 
    // Brush radius is localGrid / 2.
    const localOffset = 0.5 + (localGrid / 2);

    const snap = (val: number) => {
        if (localGrid === 0) return val;
        return Math.round(val / localGrid) * localGrid;
    };

    const newLocalPos = localPoint.clone();

    // Determine dominant axis of the face normal to know which way to stack
    const absX = Math.abs(localNormal.x);
    const absY = Math.abs(localNormal.y);
    const absZ = Math.abs(localNormal.z);

    // Apply offset on normal axis, snap on others
    if (absX > absY && absX > absZ) {
        newLocalPos.x = Math.sign(localNormal.x) * localOffset;
        newLocalPos.y = snap(localPoint.y);
        newLocalPos.z = snap(localPoint.z);
    } else if (absY > absX && absY > absZ) {
        newLocalPos.x = snap(localPoint.x);
        newLocalPos.y = Math.sign(localNormal.y) * localOffset;
        newLocalPos.z = snap(localPoint.z);
    } else {
        newLocalPos.x = snap(localPoint.x);
        newLocalPos.y = snap(localPoint.y);
        newLocalPos.z = Math.sign(localNormal.z) * localOffset;
    }

    // 4. Convert Local Pos -> World Pos -> Parent (Group) Pos
    // This chain ensures we get the correct position relative to the RuleBuilder group,
    // regardless of how the scene is scaled or centered by <Stage>.
    const worldPos = obj.localToWorld(newLocalPos);
    const groupPos = parent.worldToLocal(worldPos);

    // Precision rounding to avoid floating point jitter
    const p = 10000;
    setGhostPos([
      Math.round(groupPos.x * p) / p,
      Math.round(groupPos.y * p) / p,
      Math.round(groupPos.z * p) / p
    ]);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (ghostPos) {
      onUpdateRules([
        ...rules, 
        { 
          position: ghostPos, 
          rotation: brushRotation, 
          scale: gridScale,
          shape: brushShape
        }
      ]);
    }
  };

  const handleRemove = (index: number) => {
     const newRules = rules.filter((_, i) => i !== index);
     onUpdateRules(newRules);
  };

  // Theme Colors
  const colors = theme === 'light' ? {
    base: "#5c5346",
    baseEdge: "#3e3832",
    block: "#e6c288",
    blockHover: "#ef4444",
    blockEdge: "#c2b280",
    blockEdgeHover: "#fee2e2",
    ghost: "#fbbf24", // Amber
    ghostEdge: "#d97706"
  } : {
    base: "#222222",
    baseEdge: "#444444",
    block: "#4f46e5", // Indigo
    blockHover: "#ff4d4d",
    blockEdge: "#818cf8",
    blockEdgeHover: "#ffcccc",
    ghost: "#6366f1",
    ghostEdge: "#ffffff"
  };

  return (
    <group>
      {/* Base Shape (Level 0 Anchor) */}
      <mesh 
        geometry={baseGeo}
        onPointerMove={handlePointerMove}
        onPointerOut={() => setGhostPos(null)}
        onClick={handleClick}
        scale={[1, 1, 1]}
      >
         <meshStandardMaterial color={colors.base} transparent opacity={0.9} roughness={0.9} />
         {/* raycast={null} ensures the edges don't block clicks on the face */}
         <Edges color={colors.baseEdge} threshold={15} raycast={() => null} />
      </mesh>

      {/* Existing Rules */}
      {rules.map((rule, i) => {
        const ruleGeo = getGeometry(rule.shape || 'box'); 
        const s = rule.scale;
        return (
         <mesh 
            key={i} 
            position={rule.position}
            rotation={rule.rotation as any} // Apply rule rotation
            geometry={ruleGeo}
            scale={[s, s, s]}
            onClick={(e) => { 
                e.stopPropagation();
                handleClick(e);
            }}
            onContextMenu={(e) => { 
              e.nativeEvent.preventDefault();
              e.stopPropagation(); 
              handleRemove(i); 
            }}
            onPointerMove={(e) => {
               setHoveredRule(i);
               handlePointerMove(e);
            }}
            onPointerOut={() => {
                setHoveredRule(null);
                setGhostPos(null);
            }}
         >
            <meshStandardMaterial 
              color={hoveredRule === i ? colors.blockHover : colors.block} 
              roughness={0.2}
            />
            <Edges 
              color={hoveredRule === i ? colors.blockEdgeHover : colors.blockEdge} 
              threshold={15} 
              raycast={() => null}
            />
         </mesh>
        );
      })}

      {/* Ghost Preview */}
      {ghostPos && (
         <mesh 
            position={ghostPos}
            rotation={brushRotation as any} // Apply brush rotation
            geometry={brushGeo}
            scale={[gridScale, gridScale, gridScale]}
            raycast={() => null} // CRITICAL: Ghost ignores raycast so we can click "through" it
         >
            <meshBasicMaterial 
               color={colors.ghost} 
               transparent 
               opacity={0.5} 
               depthWrite={false}
            />
             <Edges color={colors.ghostEdge} threshold={15} raycast={() => null} />
         </mesh>
      )}
    </group>
  );
};