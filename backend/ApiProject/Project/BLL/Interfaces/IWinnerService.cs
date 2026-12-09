using Project.Dto;
using Project.Models;

namespace Project.Bll.Interfaces
{
    public interface IWinnerService
    {
        Task<Result<WinnerResultDto>> GetResultsAsync();
        Task<Result<LotteryDrawResultDto>> DrawOpenLotteryAsync();
        //Task<Result<Dictionary<Present, List<User>>>> GetPresentsWithUsersAsync();
        //Task<decimal> CalculateTotalIncomeForPresentAsync();
        //Task<Result<string>> SendWinnerEmailAsync();
    }
}