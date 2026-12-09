namespace Project.Dto;

public sealed class WinnerResultDto
{
    public int LotteryId { get; set; }
    public int Year { get; set; }
    public int LotteryPresentId { get; set; }
    public string PresentName { get; set; } = string.Empty;
    public string ImageUrl { get; set; } = string.Empty;
    public string WinnerName { get; set; } = string.Empty;
    public DateOnly LotteryDate { get; set; }
}
