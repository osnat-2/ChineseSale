using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Project.Dto;
using Project.Models;
using Project.Bll.Interfaces;
using System.Data;

namespace Project.Bll;

public sealed class DevelopmentDemoDataSeeder(
    AppDBContext dbContext,
    IUserService userService,
    IWebHostEnvironment environment,
    ILogger<DevelopmentDemoDataSeeder> logger)
{
    public const string DemoPassword = "DemoDonor2026!";

    private static readonly string[] CategoryNames =
    [
        "אירועים ושמחות",
        "יופי וכלה",
        "לימודים",
        "מוצרי חשמל",
        "ילדים ומשפחה",
        "נופש"
    ];

    private static readonly DonorSeed[] Donors =
    [
        new("רותם לוי", "050-111-1001", "demo.donor1@chinesesale.example"),
        new("יעל כהן", "050-111-1002", "demo.donor2@chinesesale.example"),
        new("נועה מזרחי", "050-111-1003", "demo.donor3@chinesesale.example"),
        new("תמר פרידמן", "050-111-1004", "demo.donor4@chinesesale.example"),
        new("דנה אברהם", "050-111-1005", "demo.donor5@chinesesale.example")
    ];

    private static readonly PresentSeed[] Presents =
    [
        new("אולם לאירוע (100 מנות)", "אירועים ושמחות", 50, 11000, "09-camera-drone.jpg"),
        new("חבילת צילום לאירוע", "אירועים ושמחות", 50, 4000, "07-photography-package.jpg"),
        new("חבילת ארוסין", "אירועים ושמחות", 40, 3500, "12-gold-necklace.jpg"),
        new("זיכוי לפאה", "יופי וכלה", 50, 10000, "10-wig.jpg"),
        new("סידור כלה (איפור ושיער)", "יופי וכלה", 30, 1800, "11-luxury-wristwatch.jpg"),
        new("חצי שנת שכר לימוד", "לימודים", 50, 9000, "02-tablet.jpg"),
        new("קורס צילום דיגיטלי", "לימודים", 20, 1500, "08-dslr-camera.jpg"),
        new("מזגן מפוצל", "מוצרי חשמל", 50, 3500, "04-split-air-conditioner.jpg"),
        new("מחשב נייד", "מוצרי חשמל", 50, 4500, "01-laptop.jpg"),
        new("מכונת כביסה", "מוצרי חשמל", 40, 3000, "05-washing-machine.jpg"),
        new("מכונת קפה אוטומטית", "מוצרי חשמל", 20, 2500, "06-automatic-espresso-machine.jpg"),
        new("מדפסת", "מוצרי חשמל", 20, 900, "03-smart-tv.jpg"),
        new("בית בובות מגנטי", "ילדים ומשפחה", 10, 350, "14-country-cabin.jpg"),
        new("סט ספרי קומיקס", "ילדים ומשפחה", 10, 250, "15-electric-bicycle.jpg"),
        new("סופ\"ש זוגי במלון", "נופש", 40, 1800, "13-weekend-hotel-stay.jpg")
    ];

    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        if (!environment.IsDevelopment())
        {
            logger.LogDebug("Skipping demo data seeding outside Development.");
            return;
        }

        var copiedImagePaths = new List<string>();
        CategorySeedResult categoryResult;
        bool lotteryCreated;
        DateOnly lotteryDate;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            IsolationLevel.Serializable,
            cancellationToken);

        try
        {
            // בדיקת כל הרשומות, כולל מחוקות, מונעת זריעה חוזרת של בסיס נתונים שכבר מכיל מתנות.
            if (await dbContext.Present.IgnoreQueryFilters().AnyAsync(cancellationToken))
            {
                logger.LogInformation("Skipping development demo data because a present already exists.");
                return;
            }

            await EnsureDonorEmailsAreAvailableAsync(cancellationToken);

            categoryResult = await GetOrCreateCategoriesAsync(cancellationToken);
            await dbContext.SaveChangesAsync(cancellationToken);

            var donorsByEmail = await CreateDonorsAsync();
            var webRootPath = GetWebRootPath();
            var imageDirectory = Path.Combine(webRootPath, "uploads", "presents");
            var imageUrls = CopyPresentImages(imageDirectory, copiedImagePaths);
            var now = DateTime.UtcNow;

            // החלוקה המעגלית מפזרת את המתנות באופן שווה בין חמשת התורמים.
            for (var index = 0; index < Presents.Length; index++)
            {
                var presentSeed = Presents[index];
                var description = $"שווי כ-{presentSeed.Value} ₪ | למימוש עד שנה מיום הזכייה | בכפוף לתקנון";
                dbContext.Present.Add(new Present
                {
                    Name = presentSeed.Name,
                    Description = description,
                    DonorId = donorsByEmail[Donors[index % Donors.Length].Email].Id,
                    CategoryId = categoryResult.Categories[presentSeed.CategoryName].Id,
                    ImageUrl = imageUrls[presentSeed.ImageFileName],
                    Quantity = 1,
                    Price = presentSeed.TicketPrice,
                    IsActive = true,
                    IsDeleted = false,
                    CreatedAt = now,
                    CreatedBy = 0
                });
            }

            lotteryDate = DateOnly.FromDateTime(DateTime.Today).AddDays(14);
            lotteryCreated = await AddLotteryIfAllowedAsync(lotteryDate, now, cancellationToken);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch
        {
            DeleteCopiedImages(copiedImagePaths);
            throw;
        }

        logger.LogInformation(
            "Inserted development demo data: {CreatedCategoryCount} categories ({ReusedCategoryCount} reused), {DonorCount} donors, {PresentCount} presents, lottery created: {LotteryCreated} for {LotteryDate}.",
            categoryResult.CreatedCount,
            CategoryNames.Length - categoryResult.CreatedCount,
            Donors.Length,
            Presents.Length,
            lotteryCreated,
            lotteryDate);
    }

    private async Task EnsureDonorEmailsAreAvailableAsync(CancellationToken cancellationToken)
    {
        var existingEmails = await dbContext.User
            .IgnoreQueryFilters()
            .Select(user => user.Email)
            .ToListAsync(cancellationToken);
        var existingEmailSet = new HashSet<string>(existingEmails, StringComparer.OrdinalIgnoreCase);

        var duplicateSeedEmails = Donors
            .Where(donor => !existingEmailSet.Add(donor.Email))
            .Select(donor => donor.Email)
            .ToArray();

        if (duplicateSeedEmails.Length > 0)
        {
            throw new InvalidOperationException(
                $"Demo donor email addresses already exist: {string.Join(", ", duplicateSeedEmails)}.");
        }
    }

    private async Task<CategorySeedResult> GetOrCreateCategoriesAsync(CancellationToken cancellationToken)
    {
        var existingCategories = await dbContext.Category
            .IgnoreQueryFilters()
            .ToListAsync(cancellationToken);
        var categories = new Dictionary<string, Category>(StringComparer.OrdinalIgnoreCase);
        var createdCount = 0;
        var now = DateTime.UtcNow;

        foreach (var name in CategoryNames)
        {
            var matches = existingCategories
                .Where(category => string.Equals(category.Name, name, StringComparison.OrdinalIgnoreCase))
                .ToArray();

            if (matches.Length > 1)
            {
                throw new InvalidOperationException($"Multiple categories already exist with the name '{name}'.");
            }

            if (matches.Length == 1)
            {
                var category = matches[0];
                if (!category.IsActive || category.IsDeleted || category.DeletedAt != null)
                {
                    category.IsActive = true;
                    category.IsDeleted = false;
                    category.DeletedAt = null;
                    category.UpdatedAt = now;
                }

                categories.Add(name, category);
                continue;
            }

            var newCategory = new Category
            {
                Name = name,
                IsActive = true,
                IsDeleted = false,
                CreatedAt = now,
                CreatedBy = 0
            };
            dbContext.Category.Add(newCategory);
            categories.Add(name, newCategory);
            createdCount++;
        }

        return new CategorySeedResult(categories, createdCount);
    }

    private async Task<Dictionary<string, User>> CreateDonorsAsync()
    {
        var donorsByEmail = new Dictionary<string, User>(StringComparer.OrdinalIgnoreCase);
        foreach (var donor in Donors)
        {
            var result = await userService.AddDonor(new UserDto
            {
                Name = donor.Name,
                Phone = donor.Phone,
                Email = donor.Email,
                Password = DemoPassword
            });

            if (!result.Success || result.Data?.SingleOrDefault() is not { } createdDonor)
            {
                throw new InvalidOperationException(
                    $"Unable to seed demo donor '{donor.Email}': {result.Message}");
            }

            donorsByEmail.Add(donor.Email, createdDonor);
        }

        return donorsByEmail;
    }

    private async Task<bool> AddLotteryIfAllowedAsync(
        DateOnly lotteryDate,
        DateTime now,
        CancellationToken cancellationToken)
    {
        if (await dbContext.Lottery
                .IgnoreQueryFilters()
                .AnyAsync(lottery => lottery.Time.Year == lotteryDate.Year, cancellationToken))
        {
            logger.LogInformation(
                "Skipping demo lottery because a lottery already exists for {LotteryYear}.",
                lotteryDate.Year);
            return false;
        }

        if (await dbContext.Lottery
                .IgnoreQueryFilters()
                .AnyAsync(
                    lottery => lottery.IsActive && !lottery.IsDeleted && !lottery.IsMadeOut,
                    cancellationToken))
        {
            logger.LogInformation("Skipping demo lottery because another lottery is already open.");
            return false;
        }

        dbContext.Lottery.Add(new Lottery
        {
            Time = lotteryDate,
            Status = LotteryStatus.Open,
            IsMadeOut = false,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = now,
            CreatedBy = 0
        });
        return true;
    }

    private Dictionary<string, string> CopyPresentImages(
        string imageDirectory,
        ICollection<string> copiedImagePaths)
    {
        var sourceDirectory = Path.Combine(environment.ContentRootPath, "SeedData", "presents");
        Directory.CreateDirectory(imageDirectory);
        var imageUrls = new Dictionary<string, string>(StringComparer.Ordinal);

        foreach (var imageFileName in Presents.Select(present => present.ImageFileName).Distinct())
        {
            var sourcePath = Path.Combine(sourceDirectory, imageFileName);
            if (!File.Exists(sourcePath))
            {
                throw new FileNotFoundException("A configured demo present image was not found.", sourcePath);
            }

            string targetPath;
            string targetFileName;
            while (true)
            {
                targetFileName = $"{Guid.NewGuid():N}.jpg";
                targetPath = Path.Combine(imageDirectory, targetFileName);
                FileStream targetStream;
                try
                {
                    targetStream = new FileStream(
                        targetPath,
                        FileMode.CreateNew,
                        FileAccess.Write,
                        FileShare.None);
                }
                catch (IOException) when (File.Exists(targetPath))
                {
                    continue;
                }

                using (targetStream)
                {
                    copiedImagePaths.Add(targetPath);
                    using var sourceStream = File.OpenRead(sourcePath);
                    sourceStream.CopyTo(targetStream);
                }

                break;
            }

            imageUrls.Add(imageFileName, $"/uploads/presents/{targetFileName}");
        }

        return imageUrls;
    }

    private string GetWebRootPath() =>
        string.IsNullOrWhiteSpace(environment.WebRootPath)
            ? Path.Combine(environment.ContentRootPath, "wwwroot")
            : environment.WebRootPath;

    private void DeleteCopiedImages(IEnumerable<string> paths)
    {
        foreach (var path in paths)
        {
            try
            {
                File.Delete(path);
            }
            catch (IOException exception)
            {
                logger.LogError(exception, "Unable to remove a demo image after seed failure.");
            }
            catch (UnauthorizedAccessException exception)
            {
                logger.LogError(exception, "Unable to remove a demo image after seed failure.");
            }
        }
    }

    private sealed record DonorSeed(string Name, string Phone, string Email);

    private sealed record PresentSeed(
        string Name,
        string CategoryName,
        int TicketPrice,
        int Value,
        string ImageFileName);

    private sealed record CategorySeedResult(
        IReadOnlyDictionary<string, Category> Categories,
        int CreatedCount);
}
