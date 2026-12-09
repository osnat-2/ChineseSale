using AutoMapper;
using Project.Bll.Interfaces;
using Project.Dal.Interfaces;
using Project.Dto;
using Project.Models;

namespace Project.Bll
{
    public class CardService : ICardService
    {
        private readonly ICardDal _cardDal;
        private readonly IMapper _mapper;

        public CardService(ICardDal cardDal, IMapper mapper)
        {
            _cardDal = cardDal;
            _mapper = mapper;
        }

        public async Task<Result<Card>> AddCard(CardDto cardDto, int userId)
        {
            if (cardDto == null || !IsValidCardRequest(userId, cardDto.PresentId, cardDto.Quantity))
            {
                return new Result<Card> { Success = false, Message = "A valid present and quantity are required.", Data = null };
            }

            var cards = Enumerable.Range(0, cardDto.Quantity)
                .Select(_ =>
                {
                    var card = _mapper.Map<Card>(cardDto);
                    card.CreatedBy = userId;
                    card.UserId = userId;
                    card.IsActive = true;
                    card.IsDeleted = false;
                    card.IsPaid = false;
                    return card;
                })
                .ToArray();

            return await _cardDal.AddCards(cards);
        }

        public Task<Result<CardAdminDto>> GetAllCardsForAdminAsync() =>
            _cardDal.GetAllCardsForAdminAsync();

        public Task<Result<CardAdminDto>> AddCardsForAdminAsync(AdminCardCreateDto request, int adminUserId)
        {
            if (request == null ||
                adminUserId <= 0 ||
                !IsValidCardRequest(request.UserId, request.PresentId, request.Quantity))
            {
                return Task.FromResult(new Result<CardAdminDto>
                {
                    Success = false,
                    Message = "A valid user, present, and quantity are required.",
                    Data = null
                });
            }

            var cards = Enumerable.Range(0, request.Quantity)
                .Select(_ => new Card
                {
                    PresentId = request.PresentId,
                    UserId = request.UserId,
                    CreatedBy = adminUserId,
                    IsActive = true,
                    IsDeleted = false,
                    IsPaid = false
                })
                .ToArray();

            return _cardDal.AddCardsForAdminAsync(request.UserId, cards);
        }

        public Task<Result<CardAdminDto>> UpdateCardPaymentForAdminAsync(int cardId, bool isPaid) =>
            cardId > 0
                ? _cardDal.UpdateCardPaymentForAdminAsync(cardId, isPaid)
                : Task.FromResult(new Result<CardAdminDto>
                {
                    Success = false,
                    Message = "Invalid card id.",
                    Data = null
                });

        public Task<Result<CardAdminDto>> DeleteCardForAdminAsync(int cardId) =>
            cardId > 0
                ? _cardDal.DeleteCardForAdminAsync(cardId)
                : Task.FromResult(new Result<CardAdminDto>
                {
                    Success = false,
                    Message = "Invalid card id.",
                    Data = null
                });

        public Task<Result<Card>> GetCardsByUserAsync(int userId, bool? isPaid = null) =>
            userId > 0
                ? _cardDal.GetCardsByUserAsync(userId, isPaid)
                : Task.FromResult(new Result<Card> { Success = false, Message = "Invalid user id.", Data = null });

        public Task<Result<Card>> DeleteCardAsync(int cardId, int userId) =>
            cardId > 0 && userId > 0
                ? _cardDal.DeleteCardAsync(cardId, userId)
                : Task.FromResult(new Result<Card> { Success = false, Message = "Invalid card or user id.", Data = null });

        public Task<Result<Card>> ProcessDevelopmentPaymentAsync(int userId, decimal amount) =>
            userId > 0 && amount >= 0
                ? _cardDal.ProcessDevelopmentPaymentAsync(userId, amount)
                : Task.FromResult(new Result<Card> { Success = false, Message = "Invalid user id or amount.", Data = null });

        private static bool IsValidCardRequest(int userId, int presentId, int quantity) =>
            userId > 0 &&
            presentId > 0 &&
            quantity >= 1 &&
            quantity <= CardDto.MaximumQuantity;
    }
}