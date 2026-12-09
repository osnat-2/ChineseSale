using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using Project.Dal.Interfaces;
using Project.Dto;
using Project.Models;
using System.Data;

namespace Project.Dal
{
    public class WinnerDal : IWinnerDal
    {
        private readonly AppDBContext dbContext;
        private readonly ILotteryDal lotteryDal;
        private readonly ILogger<WinnerDal> logger;

        public WinnerDal(
            AppDBContext dbContext,
            ILotteryDal lotteryDal,
            ILogger<WinnerDal> logger)
        {
            this.dbContext = dbContext;
            this.lotteryDal = lotteryDal;
            this.logger = logger;
        }

        public async Task<Result<WinnerResultDto>> GetResultsAsync()
        {
            try
            {
                var results = await (
                    from winner in dbContext.Winner.AsNoTracking()
                    join snapshot in dbContext.LotteryPresent.AsNoTracking()
                        on winner.LotteryPresentId equals snapshot.Id
                    join card in dbContext.Card.AsNoTracking()
                        on winner.CardId equals card.Id
                    join lottery in dbContext.Lottery.AsNoTracking()
                        on snapshot.LotteryId equals lottery.Id
                    join user in dbContext.User.IgnoreQueryFilters().AsNoTracking()
                        on card.UserId equals user.Id
                    where winner.IsActive &&
                          !winner.IsDeleted &&
                          !snapshot.IsDeleted &&
                          !card.IsDeleted &&
                          !lottery.IsDeleted
                    orderby lottery.Time.Year descending, snapshot.PresentName, winner.Id
                    select new WinnerResultDto
                    {
                        LotteryId = snapshot.LotteryId,
                        Year = lottery.Time.Year,
                        LotteryPresentId = snapshot.Id,
                        PresentName = snapshot.PresentName,
                        ImageUrl = snapshot.ImageUrl,
                        WinnerName = user.Name,
                        LotteryDate = lottery.Time
                    }).ToListAsync();

                return new Result<WinnerResultDto>
                {
                    Success = true,
                    Message = "Winner results fetched successfully.",
                    Data = results
                };
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Unable to fetch winner results.");
                return new Result<WinnerResultDto>
                {
                    Success = false,
                    Message = "Unable to fetch winner results.",
                    Data = null
                };
            }
        }

        public async Task<Result<LotteryDrawResultDto>> DrawOpenLotteryAsync()
        {
            IDbContextTransaction? transaction = null;
            try
            {
                if (dbContext.Database.IsRelational())
                {
                    transaction = await dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable);
                }

                var openLottery = await lotteryDal.GetOpenLotteryAsync();
                if (openLottery == null)
                {
                    return Failure("No lottery is open for drawing.", "LOTTERY_NOT_OPEN");
                }

                var lottery = await dbContext.Lottery.SingleAsync(item => item.Id == openLottery.Id);
                var drawnAt = DateTime.UtcNow;
                lottery.Status = LotteryStatus.Closed;
                lottery.DrawnAt = drawnAt;
                lottery.IsMadeOut = true;
                lottery.UpdatedAt = drawnAt;
                await dbContext.SaveChangesAsync();

                var presents = await dbContext.Present
                    .Where(present => present.IsActive && !present.IsDeleted)
                    .OrderBy(present => present.Id)
                    .ToListAsync();
                var presentResults = new List<LotteryDrawPresentResultDto>();

                foreach (var present in presents)
                {
                    var eligibleCards = await dbContext.Card
                        .Where(card =>
                            card.LotteryId == lottery.Id &&
                            card.PresentId == present.Id &&
                            card.IsPaid &&
                            card.IsActive &&
                            !card.IsDeleted)
                        .OrderBy(card => card.Id)
                        .ToListAsync();

                    var snapshot = await dbContext.LotteryPresent.FirstOrDefaultAsync(item =>
                        item.LotteryId == lottery.Id && item.PresentId == present.Id);
                    if (snapshot == null)
                    {
                        var donorName = await dbContext.User
                            .IgnoreQueryFilters()
                            .Where(user => user.Id == present.DonorId)
                            .Select(user => user.Name)
                            .SingleOrDefaultAsync();
                        var categoryName = await dbContext.Category
                            .IgnoreQueryFilters()
                            .Where(category => category.Id == present.CategoryId)
                            .Select(category => category.Name)
                            .SingleOrDefaultAsync();
                        if (donorName == null || categoryName == null)
                        {
                            throw new InvalidOperationException(
                                $"Present {present.Id} is missing its donor or category.");
                        }

                        snapshot = new LotteryPresent
                        {
                            LotteryId = lottery.Id,
                            PresentId = present.Id,
                            PresentName = present.Name,
                            Description = present.Description,
                            ImageUrl = present.ImageUrl,
                            Price = present.Price,
                            WinnersCount = present.Quantity,
                            TicketsSold = eligibleCards.Count,
                            WinnersDrawn = 0,
                            DonorName = donorName,
                            CategoryName = categoryName,
                            DrawnAt = drawnAt,
                            IsActive = true,
                            IsDeleted = false,
                            CreatedAt = drawnAt,
                            CreatedBy = 0
                        };
                        dbContext.LotteryPresent.Add(snapshot);
                        await dbContext.SaveChangesAsync();
                    }

                    var existingWinnerCardIds = await dbContext.Winner
                        .IgnoreQueryFilters()
                        .Where(winner =>
                            winner.LotteryPresentId == snapshot.Id &&
                            !winner.IsDeleted)
                        .Select(winner => winner.CardId)
                        .ToListAsync();
                    var alreadyUsedCardIds = await dbContext.Winner
                        .IgnoreQueryFilters()
                        .Where(winner =>
                            !winner.IsDeleted &&
                            winner.Card.LotteryId == lottery.Id &&
                            winner.Card.PresentId == present.Id)
                        .Select(winner => winner.CardId)
                        .ToListAsync();
                    var existingWinnerCount = existingWinnerCardIds.Count;
                    var winnersRequested = Math.Max(0, present.Quantity);
                    var availableCards = eligibleCards
                        .Where(card => !alreadyUsedCardIds.Contains(card.Id))
                        .ToList();
                    var winnersToDraw = Math.Min(
                        Math.Max(0, winnersRequested - existingWinnerCount),
                        availableCards.Count);

                    ShuffleFirst(availableCards, winnersToDraw);
                    var selectedCards = availableCards.Take(winnersToDraw).ToList();

                    var now = DateTime.UtcNow;
                    dbContext.Winner.AddRange(selectedCards.Select(card => new Winner
                    {
                        PresentId = snapshot.PresentId,
                        CardId = card.Id,
                        LotteryId = snapshot.LotteryId,
                        LotteryPresentId = snapshot.Id,
                        LotteryPresent = snapshot,
                        Card = card,
                        IsActive = true,
                        IsDeleted = false,
                        CreatedAt = now,
                        CreatedBy = 0
                    }));

                    snapshot.TicketsSold = eligibleCards.Count;
                    snapshot.WinnersDrawn = existingWinnerCount + selectedCards.Count;
                    snapshot.UpdatedAt = now;
                    await dbContext.SaveChangesAsync();

                    var winnerNames = await (
                        from winner in dbContext.Winner.AsNoTracking()
                        join card in dbContext.Card.AsNoTracking()
                            on winner.CardId equals card.Id
                        join user in dbContext.User.IgnoreQueryFilters().AsNoTracking()
                            on card.UserId equals user.Id
                        where winner.LotteryPresentId == snapshot.Id &&
                              !winner.IsDeleted &&
                              !card.IsDeleted
                        orderby winner.Id
                        select user.Name).ToListAsync();

                    presentResults.Add(new LotteryDrawPresentResultDto
                    {
                        LotteryPresentId = snapshot.Id,
                        PresentName = snapshot.PresentName,
                        WinnersRequested = winnersRequested,
                        TicketsSold = snapshot.TicketsSold,
                        WinnersDrawn = snapshot.WinnersDrawn,
                        WinnerNames = winnerNames
                    });
                }

                if (transaction != null)
                {
                    await transaction.CommitAsync();
                }

                return new Result<LotteryDrawResultDto>
                {
                    Success = true,
                    Message = "Lottery drawn successfully.",
                    Data = new[]
                    {
                        new LotteryDrawResultDto
                        {
                            LotteryId = lottery.Id,
                            Year = lottery.Time.Year,
                            Presents = presentResults
                        }
                    }
                };
            }
            catch (Exception exception)
            {
                if (transaction != null)
                {
                    try
                    {
                        await transaction.RollbackAsync();
                    }
                    catch (Exception rollbackException)
                    {
                        logger.LogError(rollbackException, "Unable to roll back the failed lottery draw.");
                    }
                }

                logger.LogError(exception, "Unable to draw the open lottery.");
                return Failure("Unable to draw the lottery. Please try again.", "DRAW_FAILED");
            }
            finally
            {
                if (transaction != null)
                {
                    await transaction.DisposeAsync();
                }
            }
        }

        public async Task<IReadOnlyList<WinnerEmailNotification>> GetWinnerNotificationsAsync(int lotteryId)
        {
            return await (
                from winner in dbContext.Winner.AsNoTracking()
                join snapshot in dbContext.LotteryPresent.AsNoTracking()
                    on winner.LotteryPresentId equals snapshot.Id
                join card in dbContext.Card.AsNoTracking()
                    on winner.CardId equals card.Id
                join user in dbContext.User.IgnoreQueryFilters().AsNoTracking()
                    on card.UserId equals user.Id
                where snapshot.LotteryId == lotteryId &&
                      !winner.IsDeleted &&
                      !snapshot.IsDeleted &&
                      !card.IsDeleted
                orderby winner.Id
                select new WinnerEmailNotification(
                    winner.Id,
                    user.Name,
                    user.Email,
                    snapshot.PresentName)).ToListAsync();
        }

        private static void ShuffleFirst<T>(IList<T> items, int count)
        {
            for (var index = 0; index < count; index++)
            {
                var selectedIndex = Random.Shared.Next(index, items.Count);
                (items[index], items[selectedIndex]) = (items[selectedIndex], items[index]);
            }
        }

        private static Result<LotteryDrawResultDto> Failure(string message, string? errorCode = null) => new()
        {
            Success = false,
            Message = message,
            ErrorCode = errorCode,
            Data = null
        };
    }
}
