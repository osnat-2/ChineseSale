import { presentModel } from './present';

export class cardModel {
    id!: number;
    presentId!: number;
    present?: presentModel;
    lotteryId!: number;
    year!: number;
    userId!: number;
    unitPrice!: number;
    isPaid!: boolean;
    paidAt!: string | null;
    createdAt!: Date;
}