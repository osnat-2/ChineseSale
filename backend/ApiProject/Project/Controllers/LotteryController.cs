using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Project.Bll.Interfaces;
using Project.Dto;
using Project.Models;

namespace Project.Controllers
{
    [ApiController]
    [Route("api/lottery")]
    [Authorize(Roles = "Admin")]
    public class LotteryController : ControllerBase
    {
        private readonly ILotteryService _lotteryService;
        private readonly IWinnerService _winnerService;

        public LotteryController(ILotteryService lotteryService, IWinnerService winnerService)
        {
            _lotteryService = lotteryService;
            _winnerService = winnerService;
        }

        [HttpGet]
        public async Task<ActionResult<Result<Lottery>>> GetLotteries()
        {
            var result = await _lotteryService.GetLotteriesAsync();
            return result.Success ? Ok(result) : StatusCode(StatusCodes.Status500InternalServerError, result);
        }

        [AllowAnonymous]
        [HttpGet("open")]
        public async Task<ActionResult<LotteryOpenDto>> GetOpenLottery()
        {
            return Ok(await _lotteryService.GetOpenLotteryAsync());
        }

        [HttpPost]
        public async Task<ActionResult<Result<Lottery>>> AddLottery([FromBody] LotteryDto lotteryDto)
        {
            var result = await _lotteryService.AddLotteryAsync(lotteryDto);
            return result.Success ? Ok(result) : BadRequest(result);
        }

        [HttpPut("{id:int}")]
        public async Task<ActionResult<Result<Lottery>>> UpdateLottery(int id, [FromBody] LotteryDto lotteryDto)
        {
            var result = await _lotteryService.UpdateLotteryAsync(id, lotteryDto);
            return result.Success ? Ok(result) : BadRequest(result);
        }

        [HttpPost("draw")]
        public async Task<IActionResult> DrawOpenLottery()
        {
            var result = await _winnerService.DrawOpenLotteryAsync();
            if (!result.Success || result.Data == null)
            {
                return BadRequest(new { errorCode = result.ErrorCode, message = result.Message });
            }

            return Ok(result.Data.Single());
        }
    }
}