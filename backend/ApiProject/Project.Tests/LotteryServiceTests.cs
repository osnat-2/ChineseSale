using Microsoft.EntityFrameworkCore;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using AutoMapper;
using Project.Bll;
using Project.Dal;
using Project.Dto;
using Project.Json;
using Project.Models;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;
using Xunit;

namespace Project.Tests;

public class LotteryServiceTests
{
    [Fact]
    public void LotteryDateJsonConverter_UsesIsoDateOnlyContract()
    {
        var settings = new JsonSerializerSettings();
        settings.Converters.Add(new DateOnlyJsonConverter());
        const string json = "\"2026-11-01\"";

        var date = JsonConvert.DeserializeObject<DateOnly>(json, settings);
        var serialized = JsonConvert.SerializeObject(date, settings);
        var lotteryDto = JsonConvert.DeserializeObject<LotteryDto>("{\"time\":\"2026-11-01\"}", settings);

        Assert.Equal(new DateOnly(2026, 11, 1), date);
        Assert.Equal(json, serialized);
        Assert.Equal(new DateOnly(2026, 11, 1), lotteryDto!.Time);
    }

    [Fact]
    public async Task DrawOpenLotteryAsync_CreatesSnapshotAndRetryDoesNotDuplicate()
    {
        await using var context = CreateContext();
        var (buyer, present, lottery) = await SeedDrawAsync(context, winnersCount: 2);
        context.Card.AddRange(
            CreateCard(10, buyer, present, lottery),
            CreateCard(11, buyer, present, lottery),
            CreateCard(12, buyer, present, lottery));
        await context.SaveChangesAsync();

        var result = await CreateWinnerService(context).DrawOpenLotteryAsync();

        Assert.True(result.Success);
        var draw = Assert.Single(result.Data!);
        var snapshot = Assert.Single(await context.LotteryPresent.ToListAsync());
        var winners = await context.Winner.ToListAsync();
        Assert.Equal(2, winners.Count);
        Assert.All(winners, winner =>
        {
            Assert.Equal(snapshot.Id, winner.LotteryPresentId);
            var winnerSnapshot = context.LotteryPresent.Single(item => item.Id == winner.LotteryPresentId);
            var winningCard = context.Card.Single(card => card.Id == winner.CardId);
            Assert.Equal(winnerSnapshot.LotteryId, winningCard.LotteryId);
            Assert.Equal(winnerSnapshot.PresentId, winningCard.PresentId);
        });
        Assert.Equal(present.Name, snapshot.PresentName);
        Assert.Equal(present.Description, snapshot.Description);
        Assert.Equal(present.ImageUrl, snapshot.ImageUrl);
        Assert.Equal(present.Price, snapshot.Price);
        Assert.Equal(present.Quantity, snapshot.WinnersCount);
        Assert.Equal(3, snapshot.TicketsSold);
        Assert.Equal(2, snapshot.WinnersDrawn);
        Assert.Equal(lottery.Time.Year, draw.Year);
        Assert.Equal(2, Assert.Single(draw.Presents).WinnersDrawn);

        var retry = await CreateWinnerService(context).DrawOpenLotteryAsync();

        Assert.False(retry.Success);
        Assert.Equal("LOTTERY_NOT_OPEN", retry.ErrorCode);
        Assert.Single(await context.LotteryPresent.ToListAsync());
        Assert.Equal(2, await context.Winner.CountAsync());
    }

    [Fact]
    public async Task GetResultsAsync_UsesFrozenSnapshotAfterPresentChanges()
    {
        await using var context = CreateContext();
        var (buyer, present, lottery) = await SeedDrawAsync(context, winnersCount: 1);
        context.Card.Add(CreateCard(20, buyer, present, lottery));
        await context.SaveChangesAsync();

        var draw = await CreateWinnerService(context).DrawOpenLotteryAsync();
        Assert.True(draw.Success);

        present.Name = "Edited present";
        present.ImageUrl = "edited-image.jpg";
        present.Price = 999;
        present.IsActive = false;
        await context.SaveChangesAsync();

        var result = await CreateWinnerService(context).GetResultsAsync();

        Assert.True(result.Success);
        var winnerResult = Assert.Single(result.Data!);
        var snapshot = await context.LotteryPresent.SingleAsync();
        Assert.Equal(snapshot.Id, winnerResult.LotteryPresentId);
        Assert.Equal("Present 1", winnerResult.PresentName);
        Assert.Equal("original-image.jpg", winnerResult.ImageUrl);
        Assert.Equal(buyer.Name, winnerResult.WinnerName);
        Assert.Equal(lottery.Id, winnerResult.LotteryId);
        Assert.Equal(lottery.Time.Year, winnerResult.Year);
        Assert.Equal(lottery.Time, winnerResult.LotteryDate);
        Assert.Equal(10, (await context.LotteryPresent.SingleAsync()).Price);
    }

    [Fact]
    public async Task DrawOpenLotteryAsync_ExcludesCardsAssignedToAnotherLottery()
    {
        await using var context = CreateContext();
        var (buyer, present, openLottery) = await SeedDrawAsync(context, winnersCount: 2);
        var otherLottery = CreateLottery(openLottery.Time.Year + 1, LotteryStatus.Closed);
        context.Lottery.Add(otherLottery);
        await context.SaveChangesAsync();
        context.Card.AddRange(
            CreateCard(30, buyer, present, openLottery),
            CreateCard(31, buyer, present, otherLottery));
        await context.SaveChangesAsync();

        var result = await CreateWinnerService(context).DrawOpenLotteryAsync();

        Assert.True(result.Success);
        var winner = await context.Winner
            .Include(item => item.LotteryPresent)
            .Include(item => item.Card)
            .SingleAsync();
        Assert.Equal(30, winner.Card.Id);
        Assert.Equal(openLottery.Id, winner.LotteryPresent.LotteryId);
    }

    [Fact]
    public async Task DrawOpenLotteryAsync_WithNoOpenLotteryReturnsErrorWithoutCreatingAnything()
    {
        await using var context = CreateContext();
        await context.Lottery.AddAsync(CreateLottery(DateTime.UtcNow.Year, LotteryStatus.Closed));
        await context.SaveChangesAsync();

        var result = await CreateWinnerService(context).DrawOpenLotteryAsync();

        Assert.False(result.Success);
        Assert.Equal("LOTTERY_NOT_OPEN", result.ErrorCode);
        Assert.Empty(await context.LotteryPresent.ToListAsync());
        Assert.Empty(await context.Winner.ToListAsync());
    }

    [Fact]
    public async Task DrawOpenLotteryAsync_RollsBackClosedStatusAndEarlierSnapshotsWhenLaterPresentFails()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDBContext>()
            .UseSqlite(connection)
            .Options;
        await using var context = new AppDBContext(options);
        await context.Database.EnsureCreatedAsync();
        var (buyer, firstPresent, lottery) = await SeedDrawAsync(context, winnersCount: 1);
        var invalidPresent = new Present
        {
            Id = 2,
            Name = "Invalid category",
            Description = "This present will fail snapshot creation.",
            DonorId = buyer.Id,
            CategoryId = 999,
            ImageUrl = "invalid.jpg",
            Quantity = 1,
            Price = 20,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow,
            CreatedBy = buyer.Id
        };
        context.Present.Add(invalidPresent);
        context.Card.Add(CreateCard(40, buyer, firstPresent, lottery));
        await context.SaveChangesAsync();

        var result = await CreateWinnerService(context).DrawOpenLotteryAsync();
        context.ChangeTracker.Clear();

        Assert.False(result.Success);
        Assert.Equal("DRAW_FAILED", result.ErrorCode);
        Assert.Equal(LotteryStatus.Open, (await context.Lottery.SingleAsync()).Status);
        Assert.Empty(await context.LotteryPresent.ToListAsync());
        Assert.Empty(await context.Winner.ToListAsync());
    }

    [Fact]
    public async Task AddLotteryAsync_RejectsSecondOpenLotteryAndPreservesOnePerYear()
    {
        await using var context = CreateContext();
        var dal = new LotteryDal(context, new LoggerFactory().CreateLogger<LotteryDal>());

        var first = await dal.AddLotteryAsync(CreateLottery(DateTime.UtcNow.Year, LotteryStatus.Open));
        var secondWhileOpen = await dal.AddLotteryAsync(CreateLottery(DateTime.UtcNow.Year + 1, LotteryStatus.Open));

        Assert.True(first.Success);
        Assert.False(secondWhileOpen.Success);
        Assert.Contains("another lottery is already open", secondWhileOpen.Message, StringComparison.OrdinalIgnoreCase);

        var existingLottery = await context.Lottery.SingleAsync();
        existingLottery.Status = LotteryStatus.Closed;
        existingLottery.IsMadeOut = true;
        await context.SaveChangesAsync();

        var sameYear = await dal.AddLotteryAsync(CreateLottery(existingLottery.Time.Year, LotteryStatus.Open));
        var nextYear = await dal.AddLotteryAsync(CreateLottery(existingLottery.Time.Year + 1, LotteryStatus.Open));

        Assert.False(sameYear.Success);
        Assert.True(nextYear.Success);
    }

    [Fact]
    public async Task GetOpenLotteryAsync_UsesActiveDeletedAndMadeOutFlagsAsTheOpenDefinition()
    {
        await using var context = CreateContext();
        var openByBusinessRule = CreateLottery(DateTime.UtcNow.Year, LotteryStatus.Closed);
        openByBusinessRule.IsMadeOut = false;
        var alreadyDrawn = CreateLottery(DateTime.UtcNow.Year + 1, LotteryStatus.Open);
        alreadyDrawn.IsMadeOut = true;
        context.Lottery.AddRange(openByBusinessRule, alreadyDrawn);
        await context.SaveChangesAsync();

        var openLottery = await new LotteryDal(
            context,
            new LoggerFactory().CreateLogger<LotteryDal>())
            .GetOpenLotteryAsync();

        Assert.NotNull(openLottery);
        Assert.Equal(openByBusinessRule.Id, openLottery.Id);
    }

    [Fact]
    public async Task GetOpenLotteryAsync_ReturnsIsoDateForOpenLottery()
    {
        await using var context = CreateContext();
        var lottery = CreateLottery(2026, LotteryStatus.Closed);
        lottery.Time = new DateOnly(2026, 11, 1);
        lottery.IsMadeOut = false;
        context.Lottery.Add(lottery);
        await context.SaveChangesAsync();

        var service = new LotteryService(
            new LotteryDal(context, new LoggerFactory().CreateLogger<LotteryDal>()),
            new MapperConfiguration(_ => { }).CreateMapper());
        var response = await service.GetOpenLotteryAsync();

        Assert.True(response.IsOpen);
        Assert.Equal(new DateOnly(2026, 11, 1), response.Time);

        var settings = new JsonSerializerSettings
        {
            ContractResolver = new CamelCasePropertyNamesContractResolver(),
        };
        settings.Converters.Add(new DateOnlyJsonConverter());
        var json = JsonConvert.SerializeObject(response, settings);
        Assert.Contains("\"time\":\"2026-11-01\"", json);
    }

    [Fact]
    public async Task GetOpenLotteryAsync_ReturnsNullDateWhenNoLotteryIsOpen()
    {
        await using var context = CreateContext();
        var service = new LotteryService(
            new LotteryDal(context, new LoggerFactory().CreateLogger<LotteryDal>()),
            new MapperConfiguration(_ => { }).CreateMapper());

        var response = await service.GetOpenLotteryAsync();

        Assert.False(response.IsOpen);
        Assert.Null(response.Time);

        var settings = new JsonSerializerSettings
        {
            ContractResolver = new CamelCasePropertyNamesContractResolver(),
        };
        settings.Converters.Add(new DateOnlyJsonConverter());
        var json = JsonConvert.SerializeObject(response, settings);
        Assert.Contains("\"time\":null", json);
    }

    private static AppDBContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDBContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDBContext(options);
    }

    private static async Task<(User Buyer, Present Present, Lottery Lottery)> SeedDrawAsync(
        AppDBContext context,
        int winnersCount)
    {
        var role = new Role
        {
            Id = 1,
            Name = "User",
            Description = "User",
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow
        };
        var buyer = new User
        {
            Id = 1,
            Name = "Winner Name",
            Email = "winner@example.test",
            Phone = "5551234567",
            Password = "test",
            RoleId = role.Id,
            Role = role,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow
        };
        var category = new Category
        {
            Id = 1,
            Name = "Original category",
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow
        };
        var present = new Present
        {
            Id = 1,
            Name = "Present 1",
            Description = "Original description",
            DonorId = buyer.Id,
            Donor = buyer,
            CategoryId = category.Id,
            ImageUrl = "original-image.jpg",
            Quantity = winnersCount,
            Price = 10,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow,
            CreatedBy = buyer.Id
        };
        var lottery = CreateLottery(DateTime.UtcNow.Year, LotteryStatus.Open);
        context.Role.Add(role);
        context.User.Add(buyer);
        context.Category.Add(category);
        context.Present.Add(present);
        context.Lottery.Add(lottery);
        await context.SaveChangesAsync();
        return (buyer, present, lottery);
    }

    private static Lottery CreateLottery(int year, LotteryStatus status) => new()
    {
        Time = new DateOnly(year, 10, 1),
        Status = status,
        IsMadeOut = status == LotteryStatus.Closed,
        IsActive = true,
        IsDeleted = false,
        CreatedAt = DateTime.UtcNow
    };

    private static Card CreateCard(int id, User buyer, Present present, Lottery lottery) => new()
    {
        Id = id,
        PresentId = present.Id,
        Present = present,
        LotteryId = lottery.Id,
        Lottery = lottery,
        UserId = buyer.Id,
        User = buyer,
        UnitPrice = present.Price,
        IsPaid = true,
        PaidAt = DateTime.UtcNow,
        IsActive = true,
        IsDeleted = false,
        CreatedAt = DateTime.UtcNow,
        CreatedBy = buyer.Id
    };

    private static WinnerService CreateWinnerService(AppDBContext context)
    {
        var loggerFactory = new LoggerFactory();
        var lotteryDal = new LotteryDal(context, loggerFactory.CreateLogger<LotteryDal>());
        var winnerDal = new WinnerDal(context, lotteryDal, loggerFactory.CreateLogger<WinnerDal>());
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Email:Enabled"] = "false" })
            .Build();
        return new WinnerService(
            winnerDal,
            new WinnerEmailQueue(),
            configuration,
            loggerFactory.CreateLogger<WinnerService>());
    }
}
