using System.ComponentModel.DataAnnotations;

namespace Project.Models
{
    public class LotteryPresent : BaseModel
    {
        [Required]
        public int LotteryId { get; set; }
        public Lottery Lottery { get; set; } = null!;

        [Required]
        public int PresentId { get; set; }

        [Required]
        public string PresentName { get; set; } = string.Empty;

        public string Description { get; set; } = string.Empty;

        [Required]
        public string ImageUrl { get; set; } = string.Empty;

        [Required]
        public int Price { get; set; }

        [Required]
        public int WinnersCount { get; set; }

        [Required]
        public int TicketsSold { get; set; }

        [Required]
        public int WinnersDrawn { get; set; }

        [Required]
        public string DonorName { get; set; } = string.Empty;

        [Required]
        public string CategoryName { get; set; } = string.Empty;

        [Required]
        public DateTime DrawnAt { get; set; }
    }
}
