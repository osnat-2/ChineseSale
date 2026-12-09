using Project.Models;

namespace Project.Dal.Interfaces
{
    public interface ILotteryDal
    {
        Task<Result<Lottery>> GetLotteriesAsync();
        Task<Lottery?> GetOpenLotteryAsync();
        Task<Result<Lottery>> AddLotteryAsync(Lottery lottery);
        Task<Result<Lottery>> UpdateLotteryAsync(int id, DateOnly time);
    }
}
