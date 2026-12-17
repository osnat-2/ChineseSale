namespace Project.Dto;

public sealed class LotteryOpenDto
{
    public bool IsOpen { get; init; }
    public int? LotteryId { get; init; }
    public int? Year { get; init; }
    public DateOnly? Time { get; init; }
}
