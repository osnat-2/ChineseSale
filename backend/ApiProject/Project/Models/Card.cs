using System.ComponentModel.DataAnnotations;

namespace Project.Models
{
    public class Card : BaseModel
    {
        [Required]
        public int PresentId { get; set; }
        public Present Present { get; set; } = null!;
        [Required]
        public int LotteryId { get; set; }
        public Lottery Lottery { get; set; } = null!;
        [Required]
        public int UserId { get; set; }
        public User User { get; set; } = null!;
        [Required]
        public int UnitPrice { get; set; }
        public DateTime? PaidAt { get; set; }
        [Required]
        public bool IsPaid { get; set; }
    }
}