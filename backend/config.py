from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str
    jwt_secret: str
    jwt_expire_hours: int = 8
    sync_secret: str
    admin_username: str = ""
    admin_password: str = ""
    allowed_origin: str = "http://localhost:5173"

    class Config:
        env_file = ".env"


settings = Settings()
