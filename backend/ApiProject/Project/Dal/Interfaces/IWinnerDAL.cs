using Project.Dto;
using Project.Models;

namespace Project.Dal.Interfaces
{
    public interface IWinnerDal
    {
        Task<Result<WinnerResultDto>> GetResultsAsync();
        Task<Result<LotteryDrawResultDto>> DrawOpenLotteryAsync();
        Task<IReadOnlyList<WinnerEmailNotification>> GetWinnerNotificationsAsync(int lotteryId);
        //Task<Result<Dictionary<Present, List<User>>>> GetPresentsWithUsersAsync();
        //Task<decimal> CalculateTotalIncomeForPresentAsync();
    }
}
