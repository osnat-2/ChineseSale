using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.AspNetCore.Authorization;
using Project;
using Project.Bll;
using Project.Controllers;
using Project.Dal;
using Project.Models;
using System.Reflection;
using Xunit;

namespace Project.Tests;

public class PresentManagementTests
{
    [Fact]
    public void GetMyPresents_RequiresDonorRole()
    {
        var authorization = typeof(PresentController)
            .GetMethod(nameof(PresentController.GetMyPresentsAsync))!
            .GetCustomAttribute<AuthorizeAttribute>();

        Assert.Equal("Donor", authorization?.Roles);
    }

    [Fact]
    public async Task GetAllPresents_OnlyIncludesInactiveWhenRequested()
    {
        await using var dbContext = CreateContext();
        var role = new Role { Id = 1, Name = "Donor", Description = "Gift donor", IsActive = true };
        dbContext.Role.Add(role);
        dbContext.User.Add(new User
        {
            Id = 1,
            Name = "Donor",
            Phone = "123456789",
            Email = "donor@example.com",
            RoleId = role.Id,
            Role = role,
            IsActive = true
        });
        dbContext.Present.AddRange(
            CreatePresent(1, "Active present", isActive: true),
            CreatePresent(2, "Inactive present", isActive: false));
        await dbContext.SaveChangesAsync();

        var dal = CreateDal(dbContext);
        var activeOnly = await dal.GetAllPresentsAsync(onlyActive: true);
        var allActiveStates = await dal.GetAllPresentsAsync(onlyActive: false);

        Assert.Single(activeOnly.Data!);
        Assert.Equal(2, allActiveStates.Data!.Count());
    }

    [Fact]
    public async Task GetPresentsByDonorId_ReturnsAllPresentStatusesForOnlyThatDonor()
    {
        await using var dbContext = CreateContext();
        var role = new Role { Id = 1, Name = "Donor", Description = "Gift donor", IsActive = true };
        dbContext.Role.Add(role);
        dbContext.User.AddRange(
            CreateDonor(1, role),
            CreateDonor(2, role));
        var activePresent = CreatePresent(1, "Active present", isActive: true);
        var inactivePresent = CreatePresent(2, "Inactive present", isActive: false);
        var deletedPresent = CreatePresent(3, "Deleted present", isActive: false);
        deletedPresent.IsDeleted = true;
        var otherDonorPresent = CreatePresent(4, "Other donor present", isActive: true);
        otherDonorPresent.DonorId = 2;
        dbContext.Present.AddRange(activePresent, inactivePresent, deletedPresent, otherDonorPresent);
        await dbContext.SaveChangesAsync();

        var result = await CreateDal(dbContext).GetPresentsByDonorIdAsync(1);

        Assert.True(result.Success);
        Assert.Equal(
            new[] { "Active present", "Deleted present", "Inactive present" },
            result.Data!.Select(present => present.Name));
    }

    [Fact]
    public async Task UpdatePresent_PersistsImageAndPrice()
    {
        await using var dbContext = CreateContext();
        var role = new Role { Id = 1, Name = "Donor", Description = "Gift donor", IsActive = true };
        dbContext.Role.Add(role);
        dbContext.User.Add(new User
        {
            Id = 1,
            Name = "Donor",
            Phone = "123456789",
            Email = "donor@example.com",
            RoleId = role.Id,
            Role = role,
            IsActive = true
        });
        var present = CreatePresent(1, "Gift", isActive: true);
        dbContext.Present.Add(present);
        await dbContext.SaveChangesAsync();

        var result = await CreateDal(dbContext).UpdatePresentAsync(new Present
        {
            Id = present.Id,
            Name = present.Name,
            DonorId = present.DonorId,
            CategoryId = present.CategoryId,
            Quantity = present.Quantity,
            Price = 25,
            Description = "Updated description",
            ImageUrl = "https://example.com/updated.jpg"
        });

        var updated = await dbContext.Present.SingleAsync();
        Assert.True(result.Success);
        Assert.Equal(25, updated.Price);
        Assert.Equal("https://example.com/updated.jpg", updated.ImageUrl);
        Assert.NotNull(updated.UpdatedAt);
    }

    [Fact]
    public async Task PresentResponseMapper_IncludesActiveInactiveAndSoftDeletedCategoryNames()
    {
        await using var dbContext = CreateContext();
        dbContext.Category.AddRange(
            new Category { Id = 1, Name = "Books", IsActive = true, IsDeleted = false },
            new Category { Id = 2, Name = "Home", IsActive = false, IsDeleted = false },
            new Category { Id = 3, Name = "Archived", IsActive = false, IsDeleted = true });
        await dbContext.SaveChangesAsync();
        var mapper = new PresentResponseMapper(
            new CategoryDal(dbContext, NullLogger<CategoryDal>.Instance));
        var result = new Result<Present>
        {
            Success = true,
            Message = "Loaded",
            Data = new[]
            {
                CreatePresent(1, "Book present", isActive: true),
                new Present
                {
                    Id = 2,
                    Name = "Home present",
                    Description = "Description",
                    DonorId = 1,
                    CategoryId = 2,
                    Quantity = 1,
                    Price = 10,
                    ImageUrl = "https://example.com/present.jpg",
                    IsActive = true
                },
                new Present
                {
                    Id = 3,
                    Name = "Archived present",
                    Description = "Description",
                    DonorId = 1,
                    CategoryId = 3,
                    Quantity = 1,
                    Price = 10,
                    ImageUrl = "https://example.com/present.jpg",
                    IsActive = true
                }
            }
        };

        var response = await mapper.MapPresentsAsync(result);

        Assert.True(response.Success);
        Assert.Equal("Loaded", response.Message);
        Assert.Equal(new[] { "Books", "Home", "Archived" }, response.Data!.Select(item => item.CategoryName));
    }

    [Fact]
    public async Task PresentResponseMapper_PreservesWrapperAndMapsNestedCardPresent()
    {
        await using var dbContext = CreateContext();
        dbContext.Category.Add(new Category
        {
            Id = 1,
            Name = "Archived books",
            IsActive = false,
            IsDeleted = true
        });
        await dbContext.SaveChangesAsync();
        var mapper = new PresentResponseMapper(
            new CategoryDal(dbContext, NullLogger<CategoryDal>.Instance));
        var present = CreatePresent(1, "Book present", isActive: true);
        var response = await mapper.MapCardsAsync(new Result<Card>
        {
            Success = false,
            Message = "Cards could not be loaded.",
            Data = new[]
            {
                new Card
                {
                    Id = 4,
                    PresentId = present.Id,
                    Present = present,
                    LotteryId = 1,
                    Lottery = new Lottery { Time = new DateOnly(2026, 10, 1) },
                    UserId = 1,
                    UnitPrice = 10,
                    IsPaid = false,
                    IsActive = true
                },
                new Card
                {
                    Id = 5,
                    PresentId = 99,
                    LotteryId = 1,
                    Lottery = new Lottery { Time = new DateOnly(2026, 10, 1) },
                    UserId = 1,
                    UnitPrice = 10,
                    IsPaid = false,
                    IsActive = true
                }
            }
        });

        Assert.False(response.Success);
        Assert.Equal("Cards could not be loaded.", response.Message);
        var responseCards = response.Data!;
        Assert.Equal("Archived books", responseCards.First().Present?.CategoryName);
        Assert.Null(responseCards.Last().Present);
    }

    private static AppDBContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDBContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDBContext(options);
    }

    private static PresentDal CreateDal(AppDBContext dbContext) =>
        new(dbContext, NullLogger<PresentDal>.Instance);

    private static Present CreatePresent(int id, string name, bool isActive) =>
        new()
        {
            Id = id,
            Name = name,
            Description = "Description",
            DonorId = 1,
            CategoryId = 1,
            Quantity = 1,
            Price = 10,
            ImageUrl = "https://example.com/present.jpg",
            IsActive = isActive
        };

    private static User CreateDonor(int id, Role role) =>
        new()
        {
            Id = id,
            Name = $"Donor {id}",
            Phone = "123456789",
            Email = $"donor{id}@example.com",
            RoleId = role.Id,
            Role = role,
            IsActive = true
        };
}
