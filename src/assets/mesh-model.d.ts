// Describe the numeric mesh format once instead of inferring every vertex as a literal.
export interface MeshModel<Extra=unknown> {
 materials:Record<string,{color:string;roughness:number;metalness:number}>;
 parts:{
  name:string;
  parent:string|null;
  position:number[];
  meshes:({material:string;positions:number[];normals:number[];indices:number[]}&Extra)[];
 }[];
}
export interface TexturedModel<T> extends MeshModel<{uvs:number[]}> {
 textures:Record<string,T>;
}
