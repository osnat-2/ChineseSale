using System.ComponentModel.DataAnnotations;

namespace Project.Dto;

public sealed class CardAdminDto
{
    public int Id { get; set; }
    public int BuyerId { get; set; }
    public string BuyerName { get; set; } = string.Empty;
    public int PresentId { get; set; }
    public string PresentName { get; set; } = string.Empty;
    public int LotteryId { get; set; }
    public int Year { get; set; }
    public int UnitPrice { get; set; }
    public bool IsPaid { get; set; }
    public DateTime? PaidAt { get; set; }
    public DateTime CreatedAt { get; set; }
}

public sealed class AdminCardCreateDto
{
    [Range(1, int.MaxValue)]
    public int UserId { get; set; }

    [Range(1, int.MaxValue)]
    public int PresentId { get; set; }

    [Range(1, CardDto.MaximumQuantity)]
    public int Quantity { get; set; } = 1;
}

public sealed class AdminCardPaymentDto
{
    [Required]
    public bool? IsPaid { get; set; }
}
