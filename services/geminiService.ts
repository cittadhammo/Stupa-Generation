import { GoogleGenAI, Type } from "@google/genai";
import { FractalConfig } from "../types";

export const generateFractalConfig = async (userPrompt: string): Promise<Partial<FractalConfig>> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key not found in environment");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const systemPrompt = `
    You are a 3D Geometry Expert and Fractal Artist, specializing in Stupa and architectural forms. 
    Your goal is to generate an Iterated Function System (IFS) configuration based on a user's description.
    
    The fractal is built by starting with a 'baseShape' and replacing it recursively with a set of smaller 'childShape' elements defined by 'rules'.
    
    Available Shapes:
    - box (Cube)
    - sphere
    - cylinder (Good for columns or drums)
    - cone (Good for spires)
    - dome (Hemisphere, good for the Anda)
    - prism (Hexagonal prism, good for bases)
    - torus (Rings)
    - pyramid (Square base)
    - tetrahedron
    - octahedron

    Structure Logic:
    - 'baseShape': The starting block (Level 0).
    - 'childShape': The default block.
    - 'rules': A list of transformations. Each rule can optionally have its own 'shape' to create mixed-geometry fractals (e.g., a cube that spawns cones and spheres).
    
    Each 'rule' defines the position, rotation (in radians), and uniform scale of a child element relative to its parent (which is considered to be size 1 at 0,0,0).
    
    Constraints:
    - Keep the number of rules between 2 and 12.
    - Scale should usually be less than 1 (e.g., 0.3 to 0.8).
    - Positions are usually within range -1 to 1.
    - Colors should be hex strings.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Generate a fractal configuration for: ${userPrompt}`,
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          baseShape: { type: Type.STRING, enum: ['box', 'sphere', 'cylinder', 'cone', 'dome', 'prism', 'torus', 'pyramid', 'tetrahedron', 'octahedron'] },
          childShape: { type: Type.STRING, enum: ['box', 'sphere', 'cylinder', 'cone', 'dome', 'prism', 'torus', 'pyramid', 'tetrahedron', 'octahedron'] },
          color: { type: Type.STRING },
          rules: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                scale: { type: Type.NUMBER },
                shape: { type: Type.STRING, enum: ['box', 'sphere', 'cylinder', 'cone', 'dome', 'prism', 'torus', 'pyramid', 'tetrahedron', 'octahedron'], nullable: true }
              }
            }
          }
        },
        required: ['name', 'rules', 'baseShape', 'color']
      }
    }
  });

  if (!response.text) {
    throw new Error("No response from AI");
  }

  try {
    const data = JSON.parse(response.text);
    return {
      ...data,
      childShape: data.childShape || data.baseShape, 
      rules: data.rules.map((r: any) => ({
        position: [r.position[0] || 0, r.position[1] || 0, r.position[2] || 0],
        rotation: [r.rotation[0] || 0, r.rotation[1] || 0, r.rotation[2] || 0],
        scale: r.scale || 0.5,
        shape: r.shape || undefined
      }))
    };
  } catch (e) {
    console.error("Failed to parse fractal config", e);
    throw new Error("Failed to parse AI response");
  }
};