using Project.Dto;
using Project.Models;

namespace Project.Bll.Interfaces
{
    public interface IUserService
    {
        Task<Result<string>> Login(string email, string password);
        Task<Result<User>> Register(UserDto userDto);
        Task<Result<User>> AddDonor(UserDto userDto);
        Task<Result<User>> AddAdmin(UserDto userDto);
        Task<Result<User>> GetDonorsAsync();
        Task<Result<User>> UpdateDonorAsync(int id, DonorUpdateDto donorDto);
        Task<Result<User>> DeleteDonorAsync(int id);
        Task<Result<User>> GetAllManagedUsersAsync();
        Task<Result<User>> CreateManagedUserAsync(ManagedUserCreateDto userDto, int createdBy);
        Task<Result<User>> UpdateManagedUserAsync(int id, ManagedUserUpdateDto userDto);
        Task<Result<User>> DeleteManagedUserAsync(int id);
        Task<Result<User>> GetUserProfileAsync(int userId);
        Task<Result<User>> UpdateUserProfileAsync(int userId, UserProfileUpdateDto profileDto);
    }
}
