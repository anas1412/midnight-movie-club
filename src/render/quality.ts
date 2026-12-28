export interface Quality {
  shadowSize: number;
  smaa: boolean;
  bloom: boolean;
  furShells: number;
  bodyCell: number;
  mirror: number;
}

export const quality: Quality = {
  shadowSize: 1024,
  smaa: true,
  bloom: true,
  furShells: 6,
  bodyCell: 0.03,
  mirror: 512,
};
