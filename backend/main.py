
import os
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import (
    create_engine, Column, String, Integer, Float, Text,
    DateTime, ForeignKey
)
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from pwdlib import PasswordHash

# Configuration: set these as private hosting environment variables.
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./respec.db")
SECRET_KEY = os.environ.get("SECRET_KEY", "").strip()
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY must be configured before starting ReSpec.")

if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace(
        "postgres://", "postgresql+psycopg://", 1
    )

engine_options = {}
if DATABASE_URL.startswith("sqlite"):
    engine_options["connect_args"] = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, **engine_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()
password_hash = PasswordHash.recommended()

app = FastAPI(title="ReSpec Marketplace API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Listing(Base):
    __tablename__ = "listings"
    id = Column(String, primary_key=True)
    seller_id = Column(String, ForeignKey("users.id"), nullable=False)
    title = Column(String, nullable=False)
    brand = Column(String, nullable=False)
    condition = Column(String, nullable=False)
    description = Column(Text, default="")
    price = Column(Float, nullable=False)
    status = Column(String, default="active")


class Order(Base):
    __tablename__ = "orders"
    id = Column(String, primary_key=True)
    listing_id = Column(String, ForeignKey("listings.id"))
    buyer_id = Column(String, ForeignKey("users.id"))
    seller_id = Column(String, ForeignKey("users.id"))
    amount = Column(Float, nullable=False)
    shipping_address = Column(Text, nullable=False)
    status = Column(String, default="placed")
    created_at = Column(DateTime, default=datetime.utcnow)


class TradeIn(Base):
    __tablename__ = "trade_ins"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"))
    brand = Column(String, nullable=False)
    model = Column(String, nullable=False)
    condition = Column(String, nullable=False)
    description = Column(Text, default="")
    requested_value = Column(Float, nullable=True)
    assessed_value = Column(Float, nullable=True)
    status = Column(String, default="pending")


class Dispute(Base):
    __tablename__ = "disputes"
    id = Column(String, primary_key=True)
    order_id = Column(String, ForeignKey("orders.id"))
    user_id = Column(String, ForeignKey("users.id"))
    reason = Column(String, nullable=False)
    details = Column(Text, nullable=False)
    status = Column(String, default="open")


Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def make_token(user, token_type="access"):
    expiry = datetime.now(timezone.utc) + timedelta(
        minutes=30 if token_type == "access" else 10080
    )
    return jwt.encode(
        {"sub": user.id, "type": token_type, "exp": expiry},
        SECRET_KEY,
        algorithm="HS256",
    )


def token_response(user):
    return {
        "access_token": make_token(user),
        "refresh_token": make_token(user, "refresh"),
        "token_type": "bearer",
    }


def current_user(
    authorization: str = Header(default=""),
    db: Session = Depends(get_db),
):
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")

    try:
        payload = jwt.decode(
            authorization[7:], SECRET_KEY, algorithms=["HS256"]
        )
        if payload.get("type") != "access":
            raise ValueError()
        user = db.get(User, payload["sub"])
        if not user:
            raise ValueError()
        return user
    except Exception:
        raise HTTPException(401, "Invalid or expired access token")


def require_roles(*roles):
    def check(user=Depends(current_user)):
        if user.role not in roles:
            raise HTTPException(403, "Permission denied")
        return user
    return check


class RegisterInput(BaseModel):
    email: str
    password: str = Field(min_length=10, max_length=128)
    role: str = "buyer"


class LoginInput(BaseModel):
    email: str
    password: str


class ListingInput(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    brand: str
    condition: str
    description: str = ""
    price: float = Field(gt=0, le=1000000)


class OrderInput(BaseModel):
    listing_id: str
    shipping_address: str = Field(min_length=10, max_length=1000)


class StatusInput(BaseModel):
    status: str


class TradeInput(BaseModel):
    brand: str
    model: str
    condition: str
    description: str = ""
    requested_value: float | None = None


class DisputeInput(BaseModel):
    reason: str
    details: str = Field(min_length=10, max_length=3000)


@app.get("/health")
def health():
    return {"status": "ok", "service": "ReSpec API"}


@app.post("/auth/register")
def register(data: RegisterInput, db: Session = Depends(get_db)):
    email = data.email.strip().lower()
    if data.role not in ("buyer", "seller"):
        raise HTTPException(400, "Choose buyer or seller")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(400, "Enter a valid email address")
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(409, "Email is already registered")

    user = User(
        id=str(uuid.uuid4()),
        email=email,
        password_hash=password_hash.hash(data.password),
        role=data.role,
    )
    db.add(user)
    db.commit()
    return token_response(user)


@app.post("/auth/login")
def login(data: LoginInput, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(
        email=data.email.strip().lower()
    ).first()

    if not user or not password_hash.verify(
        data.password, user.password_hash
    ):
        raise HTTPException(401, "Incorrect email or password")

    return token_response(user)


@app.post("/auth/logout", status_code=204)
def logout():
    return None


@app.get("/me")
def me(user=Depends(current_user)):
    return {"id": user.id, "email": user.email, "role": user.role}


@app.get("/listings")
def get_listings(db: Session = Depends(get_db)):
    return [
        {
            "id": x.id, "title": x.title, "brand": x.brand,
            "condition": x.condition, "description": x.description,
            "price": x.price,
        }
        for x in db.query(Listing).filter_by(status="active").all()
    ]


@app.post("/listings")
def create_listing(
    data: ListingInput,
    user=Depends(require_roles("seller", "admin")),
    db: Session = Depends(get_db),
):
    item = Listing(
        id=str(uuid.uuid4()), seller_id=user.id, **data.model_dump()
    )
    db.add(item)
    db.commit()
    return {"id": item.id, "message": "Listing created"}


@app.get("/orders")
def get_orders(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(Order).filter(
        (Order.buyer_id == user.id) | (Order.seller_id == user.id)
    ).all()
    return [
        {
            "id": o.id, "listing_id": o.listing_id,
            "buyer_id": o.buyer_id, "seller_id": o.seller_id,
            "amount": o.amount, "status": o.status,
            "created_at": o.created_at.isoformat(),
        }
        for o in rows
    ]


@app.post("/orders")
def create_order(
    data: OrderInput,
    user=Depends(require_roles("buyer")),
    db: Session = Depends(get_db),
):
    listing = db.get(Listing, data.listing_id)
    if not listing or listing.status != "active":
        raise HTTPException(404, "Listing unavailable")
    if listing.seller_id == user.id:
        raise HTTPException(400, "You cannot buy your own listing")

    order = Order(
        id=str(uuid.uuid4()), listing_id=listing.id,
        buyer_id=user.id, seller_id=listing.seller_id,
        amount=listing.price, shipping_address=data.shipping_address,
    )
    listing.status = "reserved"
    db.add(order)
    db.commit()
    return {"id": order.id, "status": order.status}


@app.patch("/orders/{order_id}")
def update_order(
    order_id: str,
    data: StatusInput,
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order or user.id not in (order.buyer_id, order.seller_id):
        raise HTTPException(404, "Order not found")

    allowed = {
        ("placed", "accepted"): order.seller_id,
        ("placed", "cancelled"): order.buyer_id,
        ("delivered", "completed"): order.buyer_id,
    }
    if allowed.get((order.status, data.status)) != user.id:
        raise HTTPException(403, "Invalid order status change")

    order.status = data.status
    db.commit()
    return {"id": order.id, "status": order.status}


@app.get("/trade-ins")
def get_tradeins(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(TradeIn).filter_by(user_id=user.id).all()
    return [
        {
            "id": x.id, "brand": x.brand, "model": x.model,
            "condition": x.condition, "description": x.description,
            "requested_value": x.requested_value,
            "assessed_value": x.assessed_value, "status": x.status,
        }
        for x in rows
    ]


@app.post("/trade-ins")
def create_tradein(
    data: TradeInput,
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    item = TradeIn(id=str(uuid.uuid4()), user_id=user.id, **data.model_dump())
    db.add(item)
    db.commit()
    return {"id": item.id, "status": item.status}


@app.get("/disputes")
def get_disputes(
    user=Depends(current_user), db: Session = Depends(get_db)
):
    query = db.query(Dispute)
    if user.role != "admin":
        query = query.filter_by(user_id=user.id)
    return [
        {
            "id": d.id, "order_id": d.order_id,
            "reason": d.reason, "details": d.details,
            "status": d.status,
        }
        for d in query.all()
    ]


@app.post("/orders/{order_id}/disputes")
def create_dispute(
    order_id: str,
    data: DisputeInput,
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order or user.id not in (order.buyer_id, order.seller_id):
        raise HTTPException(404, "Order not found")

    dispute = Dispute(
        id=str(uuid.uuid4()), order_id=order.id,
        user_id=user.id, reason=data.reason, details=data.details,
    )
    db.add(dispute)
    db.commit()
    return {"id": dispute.id, "status": dispute.status}
