using System.ComponentModel.DataAnnotations;

namespace Project.Dto;

public sealed class ManagedUserUpdateDto
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [StringLength(20, MinimumLength = 9)]
    [RegularExpression(@"^(?=.*[0-9])[0-9-]+$")]
    public string Phone { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    [StringLength(100)]
    public string Email { get; set; } = string.Empty;

    [StringLength(PasswordRules.MaxLength, MinimumLength = PasswordRules.MinLength)]
    [RegularExpression(@"(?s).*\S.*")]
    public string? Password { get; set; }

    [Range(1, int.MaxValue)]
    public int RoleId { get; set; }

    public bool IsActive { get; set; } = true;
}
