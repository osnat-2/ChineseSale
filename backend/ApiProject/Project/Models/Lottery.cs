using System.ComponentModel.DataAnnotations;

namespace Project.Models
{
    public class Lottery : BaseModel
    {
        [Required]
        public DateOnly Time { get; set; }
        [Required]
        public LotteryStatus Status { get; set; } = LotteryStatus.Open;
        public DateTime? DrawnAt { get; set; }
        [Required]
        public bool IsMadeOut { get; set; }
    }
}