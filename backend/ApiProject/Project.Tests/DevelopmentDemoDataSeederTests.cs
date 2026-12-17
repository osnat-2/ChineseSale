using AutoMapper;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Project.Bll;
using Project.Dal;
using Project.Dto;
using Project.Models;
using Project.Profiles;
using Project.Validators;
using Xunit;

namespace Project.Tests;

public class DevelopmentDemoDataSeederTests
{
    private static readonly string[] ExpectedCategoryNames =
    [
        "אירועים ושמחות",
        "יופי וכלה",
        "לימודים",
        "מוצרי חשמל",
        "ילדים ומשפחה",
        "נופש"
    ];

    private static readonly Dictionary<string, (string Category, int Price, int Value)> ExpectedPresents = new()
    {
        ["אולם לאירוע (100 מנות)"] = ("אירועים ושמחות", 50, 11000),
        ["חבילת צילום לאירוע"] = ("אירועים ושמחות", 50, 4000),
        ["חבילת ארוסין"] = ("אירועים ושמחות", 40, 3500),
        ["זיכוי לפאה"] = ("יופי וכלה", 50, 10000),
        ["סידור כלה (איפור ושיער)"] = ("יופי וכלה", 30, 1800),
        ["חצי שנת שכר לימוד"] = ("לימודים", 50, 9000),
        ["קורס צילום דיגיטלי"] = ("לימודים", 20, 1500),
        ["מזגן מפוצל"] = ("מוצרי חשמל", 50, 3500),
        ["מחשב נייד"] = ("מוצרי חשמל", 50, 4500),
        ["מכונת כביסה"] = ("מוצרי חשמל", 40, 3000),
        ["מכונת קפה אוטומטית"] = ("מוצרי חשמל", 20, 2500),
        ["מדפסת"] = ("מוצרי חשמל", 20, 900),
        ["בית בובות מגנטי"] = ("ילדים ומשפחה", 10, 350),
        ["סט ספרי קומיקס"] = ("ילדים ומשפחה", 10, 250),
        ["סופ\"ש זוגי במלון"] = ("נופש", 40, 1800)
    };

    [Fact]
    public async Task SeedAsync_InsertsDevelopmentDataOnceAndUsesUniqueValidDonors()
    {
        await using var fixture = await SeedFixture.CreateAsync();

        await fixture.Seeder.SeedAsync();
        var firstImageUrls = await fixture.DbContext.Present
            .OrderBy(present => present.Name)
            .Select(present => present.ImageUrl)
            .ToListAsync();
        await fixture.Seeder.SeedAsync();

        var categories = await fixture.DbContext.Category.ToListAsync();
        var donors = await fixture.DbContext.User.Include(user => user.Role).ToListAsync();
        var presents = await fixture.DbContext.Present.ToListAsync();
        var lottery = await fixture.DbContext.Lottery.SingleAsync();

        Assert.Equal(6, categories.Count);
        Assert.Equal(ExpectedCategoryNames.Order(), categories.Select(category => category.Name).Order());
        Assert.All(categories, category => Assert.True(category.IsActive));
        Assert.Equal(5, donors.Count);
        Assert.All(donors, donor =>
        {
            Assert.Equal("Donor", donor.Role.Name);
            Assert.True(donor.IsActive);
            Assert.True(Validator.ValidEmail(donor.Email));
            Assert.True(Validator.ValidPhone(donor.Phone));
            var donorDto = new UserDto
            {
                Name = donor.Name,
                Phone = donor.Phone,
                Email = donor.Email,
                Password = DevelopmentDemoDataSeeder.DemoPassword
            };
            Assert.True(
                System.ComponentModel.DataAnnotations.Validator.TryValidateObject(
                    donorDto,
                    new System.ComponentModel.DataAnnotations.ValidationContext(donorDto),
                    [],
                    validateAllProperties: true));
            Assert.True(BCrypt.Net.BCrypt.Verify(DevelopmentDemoDataSeeder.DemoPassword, donor.Password));
        });
        Assert.Equal(donors.Count, donors.Select(donor => donor.Email).Distinct(StringComparer.OrdinalIgnoreCase).Count());
        Assert.Equal(15, presents.Count);
        var categoryIds = categories.ToDictionary(category => category.Name, category => category.Id);
        Assert.All(presents, present =>
        {
            var expected = ExpectedPresents[present.Name];
            Assert.True(present.IsActive);
            Assert.Equal(1, present.Quantity);
            Assert.Equal(expected.Price, present.Price);
            Assert.Equal(categoryIds[expected.Category], present.CategoryId);
            Assert.Equal(
                $"שווי כ-{expected.Value} ₪ | למימוש עד שנה מיום הזכייה | בכפוף לתקנון",
                present.Description);
            Assert.Matches("^/uploads/presents/[0-9a-f]{32}\\.jpg$", present.ImageUrl);
            Assert.True(File.Exists(Path.Combine(
                fixture.Environment.WebRootPath,
                "uploads",
                "presents",
                Path.GetFileName(present.ImageUrl))));
        });
        Assert.Equal(firstImageUrls, await fixture.DbContext.Present
            .OrderBy(present => present.Name)
            .Select(present => present.ImageUrl)
            .ToListAsync());
        Assert.Equal(15, Directory.GetFiles(
            Path.Combine(fixture.Environment.WebRootPath, "uploads", "presents"),
            "*.jpg").Length);
        Assert.All(presents.GroupBy(present => present.DonorId), group => Assert.Equal(3, group.Count()));
        Assert.Equal(DateOnly.FromDateTime(DateTime.Today).AddDays(14), lottery.Time);
        Assert.Equal(LotteryStatus.Open, lottery.Status);
        Assert.True(lottery.IsActive);
        Assert.Empty(await fixture.DbContext.Card.ToListAsync());
        Assert.Empty(await fixture.DbContext.Winner.ToListAsync());
    }

    [Fact]
    public async Task SeedAsync_SkipsWhenAnyPresentAlreadyExistsIncludingSoftDeleted()
    {
        await using var fixture = await SeedFixture.CreateAsync();
        await fixture.AddExistingPresentAsync(isDeleted: true);

        await fixture.Seeder.SeedAsync();

        Assert.Equal(1, await fixture.DbContext.Present.IgnoreQueryFilters().CountAsync());
        Assert.Equal("Existing Category", (await fixture.DbContext.Category.SingleAsync()).Name);
        Assert.Equal(1, await fixture.DbContext.User.CountAsync());
        Assert.Empty(await fixture.DbContext.Lottery.ToListAsync());
        Assert.False(Directory.Exists(Path.Combine(fixture.Environment.WebRootPath, "uploads", "presents")));
    }

    [Fact]
    public async Task SeedAsync_DoesNotInsertDuplicateDonorEmailOrPartiallySeed()
    {
        await using var fixture = await SeedFixture.CreateAsync();
        var donorRole = await fixture.DbContext.Role.SingleAsync(role => role.Name == "Donor");
        fixture.DbContext.User.Add(new User
        {
            Name = "Existing Demo Donor",
            Phone = "050-111-1001",
            Email = "demo.donor1@chinesesale.example",
            Password = "existing-hash",
            RoleId = donorRole.Id,
            Role = donorRole,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow
        });
        await fixture.DbContext.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => fixture.Seeder.SeedAsync());

        Assert.Equal(1, await fixture.DbContext.User.CountAsync());
        Assert.Empty(await fixture.DbContext.Category.ToListAsync());
        Assert.Empty(await fixture.DbContext.Present.ToListAsync());
        Assert.False(Directory.Exists(Path.Combine(fixture.Environment.WebRootPath, "uploads", "presents")));
    }

    [Fact]
    public async Task SeedAsync_SkipsOutsideDevelopment()
    {
        await using var fixture = await SeedFixture.CreateAsync("Production");

        await fixture.Seeder.SeedAsync();

        Assert.Empty(await fixture.DbContext.Category.ToListAsync());
        Assert.Empty(await fixture.DbContext.User.ToListAsync());
        Assert.Empty(await fixture.DbContext.Present.ToListAsync());
        Assert.Empty(await fixture.DbContext.Lottery.ToListAsync());
        Assert.False(Directory.Exists(Path.Combine(fixture.Environment.WebRootPath, "uploads", "presents")));
    }

    [Fact]
    public async Task SeedAsync_RollsBackDatabaseAndCopiedImagesWhenAnImageIsMissing()
    {
        await using var fixture = await SeedFixture.CreateAsync();
        File.Delete(Path.Combine(
            fixture.Environment.ContentRootPath,
            "SeedData",
            "presents",
            "02-tablet.jpg"));

        await Assert.ThrowsAsync<FileNotFoundException>(() => fixture.Seeder.SeedAsync());

        Assert.Empty(await fixture.DbContext.Category.ToListAsync());
        Assert.Empty(await fixture.DbContext.User.ToListAsync());
        Assert.Empty(await fixture.DbContext.Present.ToListAsync());
        Assert.Empty(await fixture.DbContext.Lottery.ToListAsync());
        Assert.Empty(Directory.GetFiles(
            Path.Combine(fixture.Environment.WebRootPath, "uploads", "presents")));
    }

    private sealed class SeedFixture : IAsyncDisposable
    {
        private static readonly string[] ImageFileNames =
        [
            "01-laptop.jpg",
            "02-tablet.jpg",
            "03-smart-tv.jpg",
            "04-split-air-conditioner.jpg",
            "05-washing-machine.jpg",
            "06-automatic-espresso-machine.jpg",
            "07-photography-package.jpg",
            "08-dslr-camera.jpg",
            "09-camera-drone.jpg",
            "10-wig.jpg",
            "11-luxury-wristwatch.jpg",
            "12-gold-necklace.jpg",
            "13-weekend-hotel-stay.jpg",
            "14-country-cabin.jpg",
            "15-electric-bicycle.jpg"
        ];

        private SeedFixture(
            SqliteConnection connection,
            AppDBContext dbContext,
            TestWebHostEnvironment environment,
            DevelopmentDemoDataSeeder seeder,
            string rootPath)
        {
            Connection = connection;
            DbContext = dbContext;
            Environment = environment;
            Seeder = seeder;
            RootPath = rootPath;
        }

        public SqliteConnection Connection { get; }
        public AppDBContext DbContext { get; }
        public TestWebHostEnvironment Environment { get; }
        public DevelopmentDemoDataSeeder Seeder { get; }
        private string RootPath { get; }

        public static async Task<SeedFixture> CreateAsync(string environmentName = "Development")
        {
            var connection = new SqliteConnection("Data Source=:memory:");
            await connection.OpenAsync();
            var options = new DbContextOptionsBuilder<AppDBContext>()
                .UseSqlite(connection)
                .Options;
            var dbContext = new AppDBContext(options);
            await dbContext.Database.EnsureCreatedAsync();
            dbContext.Role.Add(new Role
            {
                Name = "Donor",
                Description = "Gift donor role",
                IsActive = true,
                IsDeleted = false,
                CreatedAt = DateTime.UtcNow
            });
            await dbContext.SaveChangesAsync();

            var rootPath = Path.Combine(
                Path.GetTempPath(),
                $"ChineseSale-DemoSeed-{Guid.NewGuid():N}");
            var sourceDirectory = Path.Combine(rootPath, "SeedData", "presents");
            Directory.CreateDirectory(sourceDirectory);
            foreach (var imageFileName in ImageFileNames)
            {
                await File.WriteAllBytesAsync(
                    Path.Combine(sourceDirectory, imageFileName),
                    [0xFF, 0xD8, 0xFF, 0x01]);
            }

            var environment = new TestWebHostEnvironment
            {
                ApplicationName = "Project.Tests",
                EnvironmentName = environmentName,
                ContentRootPath = rootPath,
                WebRootPath = Path.Combine(rootPath, "wwwroot"),
                ContentRootFileProvider = new NullFileProvider(),
                WebRootFileProvider = new NullFileProvider()
            };
            var userDal = new UserDal(dbContext, NullLogger<UserDal>.Instance);
            var mapper = new MapperConfiguration(configuration =>
                configuration.AddProfile<UserProfile>()).CreateMapper();
            var userService = new UserService(
                Options.Create(new JWTSettings()),
                userDal,
                mapper,
                NullLogger<UserService>.Instance);
            var seeder = new DevelopmentDemoDataSeeder(
                dbContext,
                userService,
                environment,
                NullLogger<DevelopmentDemoDataSeeder>.Instance);

            return new SeedFixture(connection, dbContext, environment, seeder, rootPath);
        }

        public async Task AddExistingPresentAsync(bool isDeleted)
        {
            var donorRole = await DbContext.Role.SingleAsync(role => role.Name == "Donor");
            var donor = new User
            {
                Name = "Existing Donor",
                Phone = "050-222-2000",
                Email = "existing@chinesesale.example",
                Password = "existing-hash",
                RoleId = donorRole.Id,
                Role = donorRole,
                IsActive = true,
                IsDeleted = false,
                CreatedAt = DateTime.UtcNow
            };
            var category = new Category
            {
                Name = "Existing Category",
                IsActive = true,
                IsDeleted = false,
                CreatedAt = DateTime.UtcNow
            };
            DbContext.AddRange(donor, category);
            await DbContext.SaveChangesAsync();
            DbContext.Present.Add(new Present
            {
                Name = "Existing Present",
                Description = "Existing",
                DonorId = donor.Id,
                Donor = donor,
                CategoryId = category.Id,
                ImageUrl = "/uploads/presents/00000000000000000000000000000000.jpg",
                Quantity = 1,
                Price = 10,
                IsActive = true,
                IsDeleted = isDeleted,
                CreatedAt = DateTime.UtcNow
            });
            await DbContext.SaveChangesAsync();
        }

        public async ValueTask DisposeAsync()
        {
            await DbContext.DisposeAsync();
            await Connection.DisposeAsync();
            if (Directory.Exists(RootPath))
            {
                Directory.Delete(RootPath, recursive: true);
            }
        }
    }

    private sealed class TestWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = string.Empty;
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = string.Empty;
        public string EnvironmentName { get; set; } = string.Empty;
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
