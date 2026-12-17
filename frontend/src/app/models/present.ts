export class presentModel {
  id!: number;
  name!: string;
  donorId!: number;
  categoryId!: number;
  categoryName?: string | null;
  quantity!: number;
  price!: number;
  description!: string;
  imageUrl!: string;
  isActive!: boolean;
}