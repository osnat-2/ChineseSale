using System.ComponentModel.DataAnnotations;

namespace Project.Models
{
    public class Category : BaseModel
    {
        [Required]
        public string Name { get; set; }
    }
}