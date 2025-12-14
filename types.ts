export type ShapeType = 'box' | 'sphere' | 'cylinder' | 'cone' | 'dome' | 'prism' | 'torus' | 'pyramid' | 'tetrahedron' | 'octahedron';

export interface TransformRule {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  shape?: ShapeType; // Optional, allows mixing shapes in the fractal
}

export interface FractalConfig {
  name: string;
  description: string;
  baseShape: ShapeType;
  childShape?: ShapeType; // Used as default if rule.shape is undefined
  color: string;
  rules: TransformRule[];
  iterations: number;
  maxInstances?: number;
}

export const INITIAL_CONFIG: FractalConfig = {
  name: "Stupa Base",
  description: "An empty plot ready for your structure.",
  baseShape: 'box',
  childShape: 'box',
  color: '#e6c288',
  iterations: 4,
  rules: []
};