using System.ComponentModel.DataAnnotations;

namespace Project.Dto
{
    public class LoginRequestDto
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;

        [Required]
        [StringLength(PasswordRules.MaxLength)]
        public string Password { get; set; } = string.Empty;
    }
}
