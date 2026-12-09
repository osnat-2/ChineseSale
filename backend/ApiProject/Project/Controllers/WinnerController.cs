using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Project.Bll.Interfaces;
using Project.Dto;
using Project.Models;

namespace Project.Controllers
{
    [ApiController]
    [Route("api/winner")]
    [Authorize(Roles = "Admin")]
    public class WinnerController : ControllerBase
    {
        private readonly IWinnerService _winnerService;

        public WinnerController(IWinnerService winnerService)
        {
            _winnerService = winnerService;
        }

        [AllowAnonymous]
        [HttpGet("results")]
        public async Task<ActionResult<Result<WinnerResultDto>>> GetResults()
        {
            var result = await _winnerService.GetResultsAsync();
            return Ok(result);
        }
    }
}