using AutoMapper;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Project.Bll.Interfaces;
using Project.Dal;
using Project.Dal.Interfaces;
using Project.Dto;
using Project.Models;
using Project.Validators;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace Project.Bll
{
    public class UserService : IUserService
    {
        private const string UserRole = "User";
        private const string DonorRole = "Donor";
        private const string AdminRole = "Admin";
        private readonly JWTSettings _jwtSettings;  // הוספת שדה להגדרות ה־JWT
        private readonly IUserDal _userDal;
        private readonly IMapper _mapper;
        private readonly ILogger<UserService> _logger;
        public UserService(IOptions<JWTSettings> jwtSettings, IUserDal user, IMapper mapper, ILogger<UserService> logger)
        {
            _jwtSettings = jwtSettings.Value;
            _userDal = user;
            _mapper = mapper;
            _logger = logger;
        }


        public async Task<Result<string>> Login(string email, string password)
        {
            if (!Validator.ValidEmail(email) || !Validator.ValidLoginPassword(password))
            {
                return new Result<string>
                {
                    Success = false,
                    Message = "Email and password are required",
                    Data = null
                };
            }

            var user = await _userDal.GetUserByEmail(email);
            if (user == null)
            {
                return new Result<string>
                {
                    Success = false,
                    Message = "Invalid email or password format"
                };
            }

            // השוואת סיסמאות: האם הסיסמה שהוזנה תואמת לסיסמה המוצפנת
            bool isPasswordValid = VerifyPassword(password, user.Password);

            if (!isPasswordValid)
            {
                _logger.LogWarning("Failed login attempt.");
                return new Result<string>
                {
                    Success = false,
                    Message = "One or more of the identification details are incorrect. Please try again."
                };
            }

            // יצירת טוקן JWT
            var tokenHandler = new JwtSecurityTokenHandler();
            var key = Encoding.UTF8.GetBytes(_jwtSettings.SecretKey);
            var tokenDescriptor = new SecurityTokenDescriptor
            {
                Subject = new ClaimsIdentity(new Claim[] {
                    new Claim(ClaimTypes.Name, user.Name),
                    new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                    new Claim(ClaimTypes.Role, user.Role?.Name ?? UserRole),
                    new Claim(ClaimTypes.Email, user.Email),
                    new Claim(ClaimTypes.MobilePhone, user.Phone ?? ""),
                    new Claim("isActive", user.IsActive.ToString().ToLower()),
                    new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
            }),
                Expires = DateTime.Now.AddMinutes(_jwtSettings.ExpirationInMinutes),
                Issuer = _jwtSettings.Issuer,
                Audience = _jwtSettings.Audience,
                SigningCredentials = new SigningCredentials(new SymmetricSecurityKey(key), SecurityAlgorithms.HmacSha256Signature)
            };

            var token = tokenHandler.CreateToken(tokenDescriptor);
            var tokenString = tokenHandler.WriteToken(token);

            _logger.LogInformation("User authentication succeeded.");
            return new Result<string>
            {
                Success = true,
                Message = tokenString
            };
        }

        public async Task<Result<User>> Register(UserDto userDto)
        {
            if (userDto == null ||
                !Validator.ValidateData(userDto.Name, userDto.Email, userDto.Phone) ||
                !Validator.ValidPassword(userDto.Password))
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Invalid user details. Passwords must be between 8 and 100 characters.",
                    Data = null
                };
            }

            if (await _userDal.GetUserByEmail(userDto.Email) != null)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "An account with this email already exists.",
                    Data = null
                };
            }

            var user = _mapper.Map<User>(userDto);
            if (user == null)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Failed to create the user.",
                    Data = null
                };
            }

            return await CreateUserAsync(user, UserRole);
        }

        public async Task<Result<User>> AddDonor(UserDto userDto) => await AddPrivilegedUserAsync(userDto, DonorRole);

        public async Task<Result<User>> AddAdmin(UserDto userDto) => await AddPrivilegedUserAsync(userDto, AdminRole);

        public Task<Result<User>> GetDonorsAsync() => _userDal.GetDonorsAsync();

        public async Task<Result<User>> UpdateDonorAsync(int id, DonorUpdateDto donorDto)
        {
            if (id <= 0 || donorDto == null ||
                !Validator.ValidateData(donorDto.Name, donorDto.Email, donorDto.Phone))
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Invalid donor details",
                    Data = null
                };
            }

            var donorDetails = new User
            {
                Name = donorDto.Name.Trim(),
                Phone = donorDto.Phone.Trim(),
                Email = donorDto.Email.Trim()
            };

            return await _userDal.UpdateDonorAsync(id, donorDetails);
        }

        public Task<Result<User>> DeleteDonorAsync(int id)
        {
            if (id <= 0)
            {
                return Task.FromResult(new Result<User>
                {
                    Success = false,
                    Message = "Invalid donor id",
                    Data = null
                });
            }

            return _userDal.DeleteDonorAsync(id);
        }

        public Task<Result<User>> GetAllManagedUsersAsync() =>
            _userDal.GetAllManagedUsersAsync();

        public async Task<Result<User>> CreateManagedUserAsync(
            ManagedUserCreateDto userDto,
            int createdBy)
        {
            if (userDto == null ||
                createdBy <= 0 ||
                !Validator.ValidateData(userDto.Name, userDto.Email, userDto.Phone) ||
                !Validator.ValidPassword(userDto.Password) ||
                userDto.RoleId <= 0)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Valid user details, password, role, and authenticated creator are required.",
                    Data = null
                };
            }

            var role = await _userDal.GetRoleById(userDto.RoleId);
            if (role == null || !role.IsActive)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "An active role must be selected.",
                    Data = null
                };
            }

            var user = new User
            {
                Name = userDto.Name.Trim(),
                Phone = userDto.Phone.Trim(),
                Email = userDto.Email.Trim(),
                Password = HashPassword(userDto.Password),
                RoleId = role.Id,
                Role = role,
                IsActive = true,
                IsDeleted = false,
                CreatedAt = DateTime.UtcNow,
                CreatedBy = createdBy
            };
            return await _userDal.CreateManagedUserAsync(user);
        }

        public async Task<Result<User>> UpdateManagedUserAsync(int id, ManagedUserUpdateDto userDto)
        {
            if (id <= 0 ||
                userDto == null ||
                !Validator.ValidateData(userDto.Name, userDto.Email, userDto.Phone) ||
                (userDto.Password != null && !Validator.ValidPassword(userDto.Password)) ||
                userDto.RoleId <= 0)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Valid user details and role are required.",
                    Data = null
                };
            }

            var role = await _userDal.GetRoleById(userDto.RoleId);
            if (role == null || !role.IsActive)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "An active role must be selected.",
                    Data = null
                };
            }

            var details = new User
            {
                Name = userDto.Name.Trim(),
                Phone = userDto.Phone.Trim(),
                Email = userDto.Email.Trim(),
                RoleId = role.Id,
                Role = role,
                IsActive = userDto.IsActive
            };
            if (userDto.Password != null)
            {
                details.Password = HashPassword(userDto.Password);
            }

            return await _userDal.UpdateManagedUserAsync(id, details);
        }

        public Task<Result<User>> DeleteManagedUserAsync(int id)
        {
            if (id <= 0)
            {
                return Task.FromResult(new Result<User>
                {
                    Success = false,
                    Message = "Invalid user id.",
                    Data = null
                });
            }

            return _userDal.DeleteManagedUserAsync(id);
        }

        public async Task<Result<User>> GetUserProfileAsync(int userId)
        {
            if (userId <= 0)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Invalid user id.",
                    Data = null
                };
            }

            return await _userDal.GetUserProfileAsync(userId);
        }

        public async Task<Result<User>> UpdateUserProfileAsync(
            int userId,
            UserProfileUpdateDto profileDto)
        {
            if (userId <= 0 ||
                profileDto == null ||
                !Validator.ValidateData(profileDto.Name, profileDto.Email, profileDto.Phone) ||
                (profileDto.Password != null && !Validator.ValidPassword(profileDto.Password)) ||
                profileDto.Name.Trim().Length is < 2 or > 100 ||
                profileDto.Phone.Trim().Length is < 9 or > 20 ||
                profileDto.Email.Trim().Length > 100)
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Invalid user profile details.",
                    Data = null
                };
            }

            var profileDetails = new User
            {
                Name = profileDto.Name.Trim(),
                Phone = profileDto.Phone.Trim(),
                Email = profileDto.Email.Trim()
            };
            if (profileDto.Password != null)
            {
                profileDetails.Password = HashPassword(profileDto.Password);
            }

            return await _userDal.UpdateUserProfileAsync(userId, profileDetails);
        }

        private async Task<Result<User>> AddPrivilegedUserAsync(UserDto userDto, string roleName)
        {
            if (userDto == null ||
                !Validator.ValidateData(userDto.Name, userDto.Email, userDto.Phone) ||
                !Validator.ValidPassword(userDto.Password))
            {
                return new Result<User>
                {
                    Success = false,
                    Message = "Invalid user details. Passwords must be between 8 and 100 characters.",
                    Data = null
                };
            }

            if (await _userDal.GetUserByEmail(userDto.Email) != null)
            {
                return new Result<User> { Success = false, Message = "Email already exists", Data = null };
            }

            var user = _mapper.Map<User>(userDto);
            return await CreateUserAsync(user, roleName);
        }

        private async Task<Result<User>> CreateUserAsync(User user, string roleName)
        {
            var role = await _userDal.GetRoleByName(roleName);
            if (role == null)
            {
                return new Result<User> { Success = false, Message = $"Role '{roleName}' was not found", Data = null };
            }

            user.RoleId = role.Id;
            user.IsActive = true;
            user.IsDeleted = false;
            user.Password = HashPassword(user.Password!);
            return await _userDal.Register(user);
        }

        private static string HashPassword(string password) =>
            Encoding.UTF8.GetByteCount(password) <= PasswordRules.BcryptMaximumBytes
                ? BCrypt.Net.BCrypt.HashPassword(password)
                : BCrypt.Net.BCrypt.EnhancedHashPassword(password);

        private static bool VerifyPassword(string password, string? passwordHash)
        {
            if (string.IsNullOrEmpty(passwordHash))
            {
                return false;
            }

            if (Encoding.UTF8.GetByteCount(password) <= PasswordRules.BcryptMaximumBytes &&
                BCrypt.Net.BCrypt.Verify(
                    password,
                    passwordHash,
                    enhancedEntropy: false,
                    hashType: BCrypt.Net.HashType.SHA384))
            {
                return true;
            }

            return BCrypt.Net.BCrypt.Verify(
                password,
                passwordHash,
                enhancedEntropy: true,
                hashType: BCrypt.Net.HashType.SHA384);
        }
    }
}