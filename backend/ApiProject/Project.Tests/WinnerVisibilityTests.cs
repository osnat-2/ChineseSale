using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Project.Bll.Interfaces;
using Project.Controllers;
using Project.Dto;
using Project.Models;
using Xunit;

namespace Project.Tests;

public class WinnerVisibilityTests
{
    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public async Task Results_ArePublicAndUseTheSameResultContractForEveryRole(string role)
    {
        var service = new StubWinnerService();
        var controller = new WinnerController(service)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        [new Claim(ClaimTypes.Role, role)],
                        "test"))
                }
            }
        };

        var response = await controller.GetResults();

        Assert.True(service.ResultsRequested);
        Assert.IsType<OkObjectResult>(response.Result);
        Assert.Single(typeof(WinnerController).GetMethod(nameof(WinnerController.GetResults))!
            .GetCustomAttributes(typeof(AllowAnonymousAttribute), inherit: true));
    }

    private sealed class StubWinnerService : IWinnerService
    {
        public bool ResultsRequested { get; private set; }

        public Task<Result<WinnerResultDto>> GetResultsAsync()
        {
            ResultsRequested = true;
            return Task.FromResult(new Result<WinnerResultDto>
            {
                Success = true,
                Data = []
            });
        }

        public Task<Result<LotteryDrawResultDto>> DrawOpenLotteryAsync() =>
            Task.FromResult(new Result<LotteryDrawResultDto>());
    }
}
