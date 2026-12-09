using System.Reflection;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Http;
using Project.Bll.Interfaces;
using Project.Controllers;
using Project.Dto;
using Project.Models;
using Xunit;

namespace Project.Tests;

public class UserControllerTests
{
    [Theory]
    [InlineData("register")]
    [InlineData("donor")]
    [InlineData("admin")]
    public async Task UserCreationResponses_DoNotExposePasswordHash(string operation)
    {
        var user = new User
        {
            Id = 42,
            Name = "Test User",
            Phone = "123456789",
            Email = "test@example.com",
            Password = "$2a$12$stored-bcrypt-hash",
            RoleId = 1,
            IsActive = true,
            IsDeleted = false
        };
        var service = new FakeUserService(user);
        var controller = new UserController(service);

        var actionResult = operation switch
        {
            "register" => await controller.Register(new UserDto()),
            "donor" => await controller.AddDonor(new UserDto()),
            _ => await controller.AddAdmin(new UserDto())
        };

        var okResult = Assert.IsType<OkObjectResult>(actionResult);
        var safeResult = Assert.IsType<Result<UserResponseDto>>(okResult.Value);
        var responseUser = Assert.Single(safeResult.Data!);

        Assert.Equal(user.Id, responseUser.Id);
        Assert.Equal(user.Email, responseUser.Email);
        Assert.DoesNotContain(
            typeof(UserResponseDto).GetProperties(),
            property => property.Name.Contains("password", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Register_DuplicateEmailReturnsBadRequestWithFrontendMessage()
    {
        var controller = new UserController(new FakeUserService(new User(), duplicateRegistration: true));

        var action = await controller.Register(new UserDto());

        var response = Assert.IsType<BadRequestObjectResult>(action);
        var result = Assert.IsType<Result<UserResponseDto>>(response.Value);
        Assert.Equal("An account with this email already exists.", result.Message);
    }

    [Fact]
    public async Task ProfileEndpoints_RequireAuthenticationAndUseTheAuthenticatedUserId()
    {
        var user = new User
        {
            Id = 42,
            Name = "Test User",
            Phone = "123456789",
            Email = "test@example.com",
            Password = "password-hash",
            IsActive = true
        };
        var service = new FakeUserService(user);
        var controller = new UserController(service)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        [new Claim(ClaimTypes.NameIdentifier, "42")],
                        "test"))
                }
            }
        };

        var getAttribute = typeof(UserController)
            .GetMethod(nameof(UserController.GetProfile))!
            .GetCustomAttribute<AuthorizeAttribute>();
        var updateAttribute = typeof(UserController)
            .GetMethod(nameof(UserController.UpdateProfile))!
            .GetCustomAttribute<AuthorizeAttribute>();
        var getResult = await controller.GetProfile();
        var updateResult = await controller.UpdateProfile(new UserProfileUpdateDto
        {
            Name = "Updated User",
            Phone = "123456789",
            Email = "updated@example.com"
        });

        Assert.NotNull(getAttribute);
        Assert.NotNull(updateAttribute);
        Assert.Equal(42, service.LastProfileUserId);
        Assert.Equal(42, service.LastUpdatedProfileUserId);
        Assert.IsType<OkObjectResult>(getResult.Result);
        Assert.IsType<OkObjectResult>(updateResult.Result);
    }

    private sealed class FakeUserService(User user, bool duplicateRegistration = false) : IUserService
    {
        public int? LastProfileUserId { get; private set; }
        public int? LastUpdatedProfileUserId { get; private set; }

        private Result<User> SuccessResult() => new()
        {
            Success = true,
            Message = "User created.",
            Data = new[] { user }
        };

        public Task<Result<string>> Login(string email, string password) =>
            Task.FromResult(new Result<string> { Success = true });

        public Task<Result<User>> Register(UserDto userDto) => Task.FromResult(
            duplicateRegistration
                ? new Result<User>
                {
                    Success = false,
                    Message = "An account with this email already exists."
                }
                : SuccessResult());

        public Task<Result<User>> AddDonor(UserDto userDto) => Task.FromResult(SuccessResult());

        public Task<Result<User>> AddAdmin(UserDto userDto) => Task.FromResult(SuccessResult());

        public Task<Result<User>> GetDonorsAsync() => Task.FromResult(SuccessResult());

        public Task<Result<User>> UpdateDonorAsync(int id, DonorUpdateDto donorDto) =>
            Task.FromResult(SuccessResult());

        public Task<Result<User>> DeleteDonorAsync(int id) => Task.FromResult(SuccessResult());

        public Task<Result<User>> GetAllManagedUsersAsync() => Task.FromResult(SuccessResult());

        public Task<Result<User>> CreateManagedUserAsync(ManagedUserCreateDto userDto, int createdBy) =>
            Task.FromResult(SuccessResult());

        public Task<Result<User>> UpdateManagedUserAsync(int id, ManagedUserUpdateDto userDto) =>
            Task.FromResult(SuccessResult());

        public Task<Result<User>> DeleteManagedUserAsync(int id) => Task.FromResult(SuccessResult());

        public Task<Result<User>> GetUserProfileAsync(int userId)
        {
            LastProfileUserId = userId;
            return Task.FromResult(SuccessResult());
        }

        public Task<Result<User>> UpdateUserProfileAsync(int userId, UserProfileUpdateDto profileDto)
        {
            LastUpdatedProfileUserId = userId;
            return Task.FromResult(SuccessResult());
        }
    }
}
