using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Project;
using Project.Bll;
using Project.Bll.Interfaces;
using Project.Controllers;
using Project.Dal;
using Project.Dto;
using Project.Models;
using Xunit;

namespace Project.Tests;

public class PresentVisibilityTests
{
    [Fact]
    public async Task NonAdmin_CannotRequestInactivePresentsFromGetAll()
    {
        await using var context = CreateContext();
        var service = new StubPresentService(
            CreatePresent(1, isActive: true),
            CreatePresent(2, isActive: false));
        var controller = CreateController(context, service, role: "User");

        var result = await controller.GetAllPresentsAsync(onlyActive: false);

        Assert.True(service.LastOnlyActive);
        Assert.Single(result.Data!);
        Assert.True(result.Data!.Single().IsActive);
    }

    [Fact]
    public async Task Admin_CanRequestInactivePresentsFromGetAll()
    {
        await using var context = CreateContext();
        var service = new StubPresentService(
            CreatePresent(1, isActive: true),
            CreatePresent(2, isActive: false));
        var controller = CreateController(context, service, role: "Admin");

        var result = await controller.GetAllPresentsAsync(onlyActive: false);

        Assert.False(service.LastOnlyActive);
        Assert.Equal(2, result.Data!.Count());
    }

    [Fact]
    public async Task DonorAndWinnerPresentReads_ExcludeInactivePresents()
    {
        await using var context = CreateContext();
        var service = new StubPresentService(
            CreatePresent(1, isActive: true),
            CreatePresent(2, isActive: false));
        var donorController = CreateController(context, service, role: "Donor", userId: 7);
        var donorAction = await donorController.GetMyPresentsAsync();
        var donorResponse = Assert.IsType<OkObjectResult>(donorAction);
        var donorPresents = Assert.IsType<Result<PresentResponseDto>>(donorResponse.Value);

        var publicController = CreateController(context, service);
        var winnerPresents = await publicController.GetAllPresentsWithWinnersAsync();

        Assert.Single(donorPresents.Data!);
        Assert.Single(winnerPresents.Data!);
        Assert.All(donorPresents.Data!, present => Assert.True(present.IsActive));
        Assert.All(winnerPresents.Data!, present => Assert.True(present.IsActive));
    }

    private static PresentController CreateController(
        AppDBContext context,
        StubPresentService service,
        string? role = null,
        int userId = 0)
    {
        var claims = new List<Claim>();
        if (role != null)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        if (userId > 0)
        {
            claims.Add(new Claim(ClaimTypes.NameIdentifier, userId.ToString()));
        }

        return new PresentController(
            service,
            new PresentResponseMapper(new CategoryDal(context, NullLogger<CategoryDal>.Instance)),
            imageStorage: null!)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(claims, "test"))
                }
            }
        };
    }

    private static AppDBContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDBContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDBContext(options);
    }

    private static Present CreatePresent(int id, bool isActive) => new()
    {
        Id = id,
        Name = $"Present {id}",
        Description = "Description",
        DonorId = 1,
        CategoryId = 1,
        ImageUrl = "https://example.com/present.jpg",
        Quantity = 1,
        Price = 10,
        IsActive = isActive
    };

    private sealed class StubPresentService(params Present[] presents) : IPresentService
    {
        public bool? LastOnlyActive { get; private set; }

        private Result<Present> Result(IEnumerable<Present>? data = null) => new()
        {
            Success = true,
            Message = "Loaded",
            Data = data ?? presents
        };

        public Task<Result<Present>> GetAllPresentsAsync(
            bool onlyActive = true,
            string? search = null,
            int? categoryId = null,
            string? sortBy = null,
            string? sortDirection = null)
        {
            LastOnlyActive = onlyActive;
            return Task.FromResult(Result(onlyActive ? presents.Where(present => present.IsActive) : presents));
        }

        public Task<Result<Present>> GetPresentsByDonorIdAsync(int donorId) =>
            Task.FromResult(Result(presents));

        public Task<Result<Present>> GetPresentByIdAsync(int id) =>
            Task.FromResult(Result(presents.Where(present => present.Id == id && present.IsActive)));

        public Task<Result<Present>> AddPresentAsync(PresentDto presentDto) =>
            Task.FromResult(Result());

        public Task<Result<Present>> DeletePresentAsync(int presentId) =>
            Task.FromResult(Result());

        public Task<Result<Present>> UpdatePresentAsync(int id, PresentDto presentDto) =>
            Task.FromResult(Result());

        public Task<Result<Present>> GetPresentsByNameAsync(string name) =>
            Task.FromResult(Result(presents.Where(present => present.IsActive)));

        public Task<Result<Present>> GetPresentsByDonorNameAsync(string donorName) =>
            Task.FromResult(Result(presents.Where(present => present.IsActive)));

        public Task<Result<Present>> GetPresentsByBuyerCountAsync(int buyerCount) =>
            Task.FromResult(Result(presents.Where(present => present.IsActive)));

        public Task<Result<Present>> GetPresentsByPriceAsync() =>
            Task.FromResult(Result(presents.Where(present => present.IsActive)));

        public Task<Result<Present>> GetPresentsByCategoryAsync() =>
            Task.FromResult(Result(presents.Where(present => present.IsActive)));

        public Task<Result<Present>> GetAllPresentsWithWinnersAsync() =>
            Task.FromResult(Result(presents));
    }
}
