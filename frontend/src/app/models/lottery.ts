export class lotteryModel {
    id!: number;
    time!: string;
    status!: number;
    drawnAt!: string | null;
    isMadeOut!: boolean;
    isActive!: boolean;
}

export interface OpenLotteryModel {
    isOpen: boolean;
    lotteryId: number | null;
    year: number | null;
    time?: string | null;
}

export interface LotteryDrawPresentResultModel {
    lotteryPresentId: number;
    presentName: string;
    winnersRequested: number;
    ticketsSold: number;
    winnersDrawn: number;
    winnerNames: string[];
}

export interface LotteryDrawResultModel {
    lotteryId: number;
    year: number;
    presents: LotteryDrawPresentResultModel[];
}