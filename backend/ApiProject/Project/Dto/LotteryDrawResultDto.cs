namespace Project.Dto;

public sealed class LotteryDrawResultDto
{
    public int LotteryId { get; init; }
    public int Year { get; init; }
    public IReadOnlyList<LotteryDrawPresentResultDto> Presents { get; init; } = [];
}

public sealed class LotteryDrawPresentResultDto
{
    public int LotteryPresentId { get; init; }
    public string PresentName { get; init; } = string.Empty;
    public int WinnersRequested { get; init; }
    public int TicketsSold { get; init; }
    public int WinnersDrawn { get; init; }
    public IReadOnlyList<string> WinnerNames { get; init; } = [];
}

public sealed record WinnerEmailNotification(
    int WinnerId,
    string Name,
    string Email,
    string PresentName);
