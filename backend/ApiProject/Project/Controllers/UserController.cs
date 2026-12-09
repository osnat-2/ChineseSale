using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Project.Bll;
using Project.Bll.Interfaces;
using Project.Dal.Interfaces;
using Project.Dto;
using Project.Models;
using System.Security.Claims;

namespace Project.Controllers
{
    [ApiController]
    [Route("api/auth")] // ������ �� ����� ������ ���
    public class UserController : ControllerBase
    {
        private readonly IUserService _userService;

        public UserController(IUserService userService)
        {
            _userService = userService;
        }

        [HttpPost("login")]
        [AllowAnonymous]
        [EnableRateLimiting("login")]
        public async Task<IActionResult> LoginUserAsync([FromBody] LoginRequestDto loginRequest)
        {
            var result = await _userService.Login(loginRequest.Email, loginRequest.Password);
            if (result.Success)
            {
                return Ok(result);
            }
            return Unauthorized();
        }

        // ����� �-POST �� ���� "register" ����� ����� �� ������� �-Body
        [HttpPost("register")]
        [AllowAnonymous]
        public async Task<IActionResult> Register([FromBody] UserDto userDto) // ��� �� ������ �-FromBody
        {
            var result = await _userService.Register(userDto);
            var safeResult = ToSafeUserResult(result);
            return result.Success ? Ok(safeResult) : BadRequest(safeResult);
        }

        [HttpPost("addDonor")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> AddDonor([FromBody] UserDto userDto) //  -FromBody
        {
            var result = await _userService.AddDonor(userDto);
            var safeResult = ToSafeUserResult(result);
            return result.Success ? Ok(safeResult) : BadRequest(safeResult);
        }

        [HttpPost("addAdmin")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> AddAdmin([FromBody] UserDto userDto) //  -FromBody
        {
            var result = await _userService.AddAdmin(userDto);
            var safeResult = ToSafeUserResult(result);
            return result.Success ? Ok(safeResult) : BadRequest(safeResult);
        }

        [HttpGet("profile")]
        [Authorize]
        public async Task<ActionResult<Result<UserProfileResponseDto>>> GetProfile()
        {
            if (!TryGetCurrentUserId(out var userId))
            {
                return Unauthorized();
            }

            var result = await _userService.GetUserProfileAsync(userId);
            var safeResult = ToSafeProfileResult(result);
            return result.Success ? Ok(safeResult) : NotFound(safeResult);
        }

        [HttpPut("profile")]
        [Authorize]
        public async Task<ActionResult<Result<UserProfileResponseDto>>> UpdateProfile(
            [FromBody] UserProfileUpdateDto? profileDto)
        {
            if (profileDto == null)
            {
                return BadRequest(new Result<UserProfileResponseDto>
                {
                    Success = false,
                    Message = "User profile details are required.",
                    Data = null
                });
            }

            if (!TryGetCurrentUserId(out var userId))
            {
                return Unauthorized();
            }

            var result = await _userService.UpdateUserProfileAsync(userId, profileDto);
            var safeResult = ToSafeProfileResult(result);
            if (result.Success)
            {
                return Ok(safeResult);
            }

            return result.Message?.Contains("not found", StringComparison.OrdinalIgnoreCase) == true
                ? NotFound(safeResult)
                : BadRequest(safeResult);
        }

        private bool TryGetCurrentUserId(out int userId) =>
            int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId) && userId > 0;

        private static Result<UserProfileResponseDto> ToSafeProfileResult(Result<User> result) =>
            new()
            {
                Success = result.Success,
                Message = result.Message,
                Data = result.Data?.Select(user => new UserProfileResponseDto
                {
                    Name = user.Name,
                    Phone = user.Phone,
                    Email = user.Email
                }).ToList()
            };

        private static Result<UserResponseDto> ToSafeUserResult(Result<User> result)
        {
            return new Result<UserResponseDto>
            {
                Success = result.Success,
                Message = result.Message,
                Data = result.Data?.Select(user => new UserResponseDto
                {
                    Id = user.Id,
                    Name = user.Name,
                    Phone = user.Phone,
                    Email = user.Email,
                    IsActive = user.IsActive
                }).ToList()
            };
        }
    }
}